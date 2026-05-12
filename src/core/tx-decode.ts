import { VersionedTransaction, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import type { DecodedInstruction } from "../types.js";

const SPL_TOKEN_IX = {
  0: "InitializeMint",
  1: "InitializeAccount",
  3: "Transfer",
  4: "Approve",
  5: "Revoke",
  6: "SetAuthority",
  7: "MintTo",
  8: "Burn",
  9: "CloseAccount",
  12: "TransferChecked",
  13: "ApproveChecked",
  14: "MintToChecked",
  15: "BurnChecked",
} as const;

const ALLOWLISTED_PROGRAMS = new Set<string>([
  // Add known-good program ids here. Conservatively empty for v1 so any approval
  // to a non-system/SPL token program counts as elevated risk.
  "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
  "JUP4Fb2cqiRUcaTHdrPC8h2gNsA2ETXiPDD33WcGuJB",
]);

export interface DecodeResult {
  steps: DecodedInstruction[];
  payer: string;
  programIds: string[];
  hasDangerous: boolean;
}

export function decodeTransaction(base64OrBase58: string): DecodeResult {
  const raw = decodeInput(base64OrBase58);
  const { tx, accountKeys } = parseTx(raw);

  const steps: DecodedInstruction[] = [];

  for (const ix of tx.message.compiledInstructions ?? []) {
    const programId = accountKeys[ix.programIdIndex]?.toBase58() ?? "<unknown>";
    const ixAccounts = ix.accountKeyIndexes.map((i) => accountKeys[i]?.toBase58() ?? "<unknown>");
    const data = Buffer.from(ix.data);

    if (programId === SystemProgram.programId.toBase58()) {
      steps.push(decodeSystem(data, ixAccounts));
    } else if (programId === TOKEN_PROGRAM_ID.toBase58() || programId === TOKEN_2022_PROGRAM_ID.toBase58()) {
      steps.push(decodeSplToken(data, ixAccounts, programId));
    } else {
      steps.push({
        program: programId,
        kind: "unknown",
        summary: `Calls an unknown program (${shorten(programId)}). Sentinel cannot decode this instruction without a plugin.`,
        details: { programId, dataBytes: data.length },
        isDangerous: !ALLOWLISTED_PROGRAMS.has(programId),
        dangerReason: ALLOWLISTED_PROGRAMS.has(programId)
          ? undefined
          : "Unknown program — could be a drainer. Verify the program ID against the dApp's official documentation before signing.",
      });
    }
  }

  return {
    steps,
    payer: accountKeys[0]?.toBase58() ?? "<unknown>",
    programIds: [...new Set(steps.map((s) => s.program))],
    hasDangerous: steps.some((s) => s.isDangerous),
  };
}

function decodeInput(s: string): Buffer {
  const trimmed = s.trim();
  if (/^[A-Za-z0-9+/=]+$/.test(trimmed) && trimmed.length % 4 === 0) {
    try {
      return Buffer.from(trimmed, "base64");
    } catch {
      // fall through
    }
  }
  // Last resort: try base64 anyway
  return Buffer.from(trimmed, "base64");
}

function parseTx(raw: Buffer): { tx: VersionedTransaction; accountKeys: PublicKey[] } {
  try {
    const tx = VersionedTransaction.deserialize(raw);
    const keys = tx.message.staticAccountKeys ?? [];
    return { tx, accountKeys: keys };
  } catch {
    const legacy = Transaction.from(raw);
    const v = new VersionedTransaction(legacy.compileMessage());
    return { tx: v, accountKeys: v.message.staticAccountKeys ?? [] };
  }
}

function decodeSystem(data: Buffer, accounts: string[]): DecodedInstruction {
  if (data.length >= 4) {
    const kind = data.readUInt32LE(0);
    if (kind === 2 && data.length >= 12) {
      const lamports = Number(data.readBigUInt64LE(4));
      const sol = lamports / 1e9;
      return {
        program: "System Program",
        kind: "Transfer (SOL)",
        summary: `Transfer ${sol} SOL from ${shorten(accounts[0])} to ${shorten(accounts[1])}.`,
        details: { from: accounts[0], to: accounts[1], lamports, sol },
        isDangerous: false,
      };
    }
  }
  return {
    program: "System Program",
    kind: "unknown-system",
    summary: "An unrecognized System Program instruction.",
    details: { dataBytes: data.length },
  };
}

function decodeSplToken(data: Buffer, accounts: string[], programId: string): DecodedInstruction {
  const ixId = data[0];
  const name = SPL_TOKEN_IX[ixId as keyof typeof SPL_TOKEN_IX] ?? `tag-${ixId}`;

  if (name === "Transfer" && data.length >= 9) {
    const amount = Number(data.readBigUInt64LE(1));
    return {
      program: programId === TOKEN_2022_PROGRAM_ID.toBase58() ? "SPL Token-2022" : "SPL Token",
      kind: "Transfer",
      summary: `Transfer ${amount} token units from ${shorten(accounts[0])} to ${shorten(accounts[1])} (authority ${shorten(accounts[2])}).`,
      details: { source: accounts[0], destination: accounts[1], authority: accounts[2], amount },
    };
  }

  if (name === "TransferChecked" && data.length >= 10) {
    const amount = Number(data.readBigUInt64LE(1));
    const decimals = data[9];
    return {
      program: programId === TOKEN_2022_PROGRAM_ID.toBase58() ? "SPL Token-2022" : "SPL Token",
      kind: "TransferChecked",
      summary: `Transfer ${amount} token units (decimals=${decimals}) from ${shorten(accounts[0])} to ${shorten(accounts[2])}.`,
      details: { source: accounts[0], mint: accounts[1], destination: accounts[2], authority: accounts[3], amount, decimals },
    };
  }

  if (name === "Approve" && data.length >= 9) {
    const amount = data.readBigUInt64LE(1);
    const unlimited = amount === BigInt("0xFFFFFFFFFFFFFFFF") || amount >= BigInt("18446744073709551000");
    const delegate = accounts[1];
    const safeProgram = ALLOWLISTED_PROGRAMS.has(delegate);
    return {
      program: programId === TOKEN_2022_PROGRAM_ID.toBase58() ? "SPL Token-2022" : "SPL Token",
      kind: "Approve",
      summary: unlimited
        ? `Grant UNLIMITED spend permission to ${shorten(delegate)} over token account ${shorten(accounts[0])}.`
        : `Grant ${amount.toString()} token-unit spend permission to ${shorten(delegate)} over ${shorten(accounts[0])}.`,
      details: { tokenAccount: accounts[0], delegate, owner: accounts[2], amount: amount.toString() },
      isDangerous: unlimited && !safeProgram,
      dangerReason: unlimited && !safeProgram
        ? "Unlimited token approval to a non-allowlisted address. This is the signature pattern used by token drainers."
        : undefined,
    };
  }

  if (name === "ApproveChecked" && data.length >= 10) {
    const amount = data.readBigUInt64LE(1);
    const unlimited = amount === BigInt("0xFFFFFFFFFFFFFFFF") || amount >= BigInt("18446744073709551000");
    const delegate = accounts[2];
    const safeProgram = ALLOWLISTED_PROGRAMS.has(delegate);
    return {
      program: programId === TOKEN_2022_PROGRAM_ID.toBase58() ? "SPL Token-2022" : "SPL Token",
      kind: "ApproveChecked",
      summary: unlimited
        ? `Grant UNLIMITED spend permission to ${shorten(delegate)} over token account ${shorten(accounts[0])}.`
        : `Grant ${amount.toString()} token-unit spend permission to ${shorten(delegate)}.`,
      details: { tokenAccount: accounts[0], mint: accounts[1], delegate, owner: accounts[3], amount: amount.toString() },
      isDangerous: unlimited && !safeProgram,
      dangerReason: unlimited && !safeProgram
        ? "Unlimited token approval to a non-allowlisted address. Drainer signature pattern."
        : undefined,
    };
  }

  if (name === "SetAuthority") {
    return {
      program: programId === TOKEN_2022_PROGRAM_ID.toBase58() ? "SPL Token-2022" : "SPL Token",
      kind: "SetAuthority",
      summary: `Transfer authority of ${shorten(accounts[0])} to a new account.`,
      details: { account: accounts[0], currentAuthority: accounts[1] },
      isDangerous: true,
      dangerReason: "SetAuthority transfers ownership control of a token account or mint. This is almost never legitimate when triggered from a wallet popup.",
    };
  }

  return {
    program: programId === TOKEN_2022_PROGRAM_ID.toBase58() ? "SPL Token-2022" : "SPL Token",
    kind: name,
    summary: `SPL Token instruction "${name}" — Sentinel does not decode this variant yet. Inspect carefully.`,
    details: { rawTag: ixId, dataBytes: data.length },
    isDangerous: name === "Burn" || name === "BurnChecked",
    dangerReason: name === "Burn" || name === "BurnChecked"
      ? "Burn instructions permanently destroy tokens. Verify before signing."
      : undefined,
  };
}

function shorten(addr: string | undefined): string {
  if (!addr || addr.length < 10) return addr ?? "<unknown>";
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}
