// What a player's own key, or an agent's, agrees to: one call on the order book, word for word. It works once, and only for about a
// minute. The app makes them and the engine reads them, with this same file. S is the Stellar SDK, handed in, so the app can load it late.
import deployment from '../deployment.json' with { type: 'json' };

const NETWORK = 'Test SDF Network ; September 2015';
export const LASTS = 12; // ledgers a player's signature is good for, about a minute
/** lunch's own key, which delivers what players and market makers sign. They name it, so nobody else can use what they signed. */
export const LUNCH = deployment.deliverer;
const TICKS = 1000;
const num = (S, value, type) => S.nativeToScVal(BigInt(value), { type });
const u32 = (S, value) => S.nativeToScVal(value, { type: 'u32' });
/** The contract speaks of buying Up, and prices are always Up's. side: 0 Up, 1 Down, price: that side's, in tenths of a cent. And back. */
export const upPrice = (side, price) => (side === 0 ? price : TICKS - price);

/** Buy up to `size` of a side at `price` or better, for at most `spend` in all (0 when it only sells what's there). by: who may deliver it. */
export const betArgs = (S, { account, by = LUNCH, market, side, price, size, spend }) => [
    S.nativeToScVal(
        {
            account: BigInt(account),
            bid: side === 0,
            by: S.Address.fromString(by),
            market: BigInt(market),
            price: upPrice(side, price),
            size: BigInt(size),
            spend: BigInt(spend)
        },
        {
            type: {
                account: ['symbol', 'u64'],
                bid: ['symbol'],
                by: ['symbol'],
                market: ['symbol', 'u64'],
                price: ['symbol', 'u32'],
                size: ['symbol', 'i128'],
                spend: ['symbol', 'i128']
            }
        }
    )
];
/** The most a sale may take out of the account, in the contract's units: nothing. Unless they have more in that round (`alone` false): Stellar pays
 *  matching Up and Down shares out at once, so there may be none left to sell, and then it buys them back, at `price` for that side or better. */
export const saleSpend = (size, price, fee, alone) =>
    alone ? 0 : Math.ceil((size / 1000) * price + ((size / 1000) * 500 * fee) / 10_000);
/** An order that waits on the book at its price. n: any number this account hasn't used. */
export const orderArgs = (S, { account, by = LUNCH, n, market, side, price, size }) => [
    S.Address.fromString(by).toScVal(),
    num(S, account, 'u64'),
    num(S, n, 'u64'),
    num(S, market, 'u64'),
    S.nativeToScVal(side === 0),
    u32(S, upPrice(side, price)),
    num(S, size, 'i128'),
    S.xdr.ScVal.scvVec([]),
    S.nativeToScVal(true)
];
export const cancelArgs = (S, { account, n }) => [num(S, account, 'u64'), num(S, n, 'u64')];
/** Who a bet meets: waiting orders first, [account, n] each, then a market maker's quote for the rest, or none. */
export const meetArgs = (S, against, quote) => [
    S.xdr.ScVal.scvVec(
        against.map(([account, n, size]) =>
            S.xdr.ScVal.scvVec([num(S, account, 'u64'), num(S, n, 'u64'), num(S, size, 'i128')])
        )
    ),
    quote
        ? S.nativeToScVal(
              { maker: BigInt(quote.maker), price: quote.price, size: BigInt(quote.size) },
              { type: { maker: ['symbol', 'u64'], price: ['symbol', 'u32'], size: ['symbol', 'i128'] } }
          )
        : S.xdr.ScVal.scvVoid()
];

/** Signs one call of `fn` with exactly these arguments. key: a Keypair, or a browser's own key as { publicKey(), browser(bytes) }. */
export const word = (S, { key, contract, fn, args, until }) =>
    S.authorizeInvocation({
        signer: key.browser ? (_, payload) => key.browser(payload) : key,
        publicKey: key.publicKey(),
        validUntilLedgerSeq: until,
        networkPassphrase: NETWORK,
        invocation: new S.xdr.SorobanAuthorizedInvocation({
            function: S.xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
                new S.xdr.InvokeContractArgs({
                    contractAddress: S.Address.fromString(contract).toScAddress(),
                    functionName: fn,
                    args
                })
            ),
            subInvocations: []
        })
    });

/** What a signature says, or null when it isn't one for this contract: { fn, args, words, until, entry }. words are the arguments as signed. */
export function readWord(S, text, contract) {
    try {
        const entry = S.xdr.SorobanAuthorizationEntry.fromXDR(text, 'base64'),
            {
                credentials,
                rootInvocation: { function: f, subInvocations }
            } = entry,
            by = credentials.address ?? credentials.addressV2;
        if (
            !by ||
            !f.contractFn ||
            subInvocations.length ||
            S.Address.fromScAddress(f.contractFn.contractAddress).toString() !== contract
        )
            return null;
        return {
            fn: String(f.contractFn.functionName),
            args: f.contractFn.args.map(a => S.scValToNative(a)),
            words: [...f.contractFn.args],
            until: Number(by.signatureExpirationLedger),
            entry
        };
    } catch {
        return null;
    }
}
