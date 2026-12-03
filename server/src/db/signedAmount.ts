const CREDIT_SIGN = { $cond: [{ $eq: ["$direction", "credit"] }, -1, 1] };

export const signedAmountOf = (amount: unknown = "$amount") => ({ $multiply: [amount, CREDIT_SIGN] });
