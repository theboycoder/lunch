# Stellar Markets

Binary options trading platform on Stellar. Predict whether XLM will go up or down in 15-minute windows and trade against other users on-chain.

![Stellar Markets](https://img.shields.io/badge/Stellar-Soroban-blue) ![React](https://img.shields.io/badge/React-18-61dafb) ![Vite](https://img.shields.io/badge/Vite-5-646cff)

## How It Works

1. **Pick a window** - Choose a 15-minute market window (live or upcoming)
2. **Place your bet** - Go Up or Down on XLM/USD price movement
3. **Wait for resolution** - Market resolves via Chainlink oracle at window close
4. **Collect winnings** - Winners split the losing side's pool proportionally

## Features

- **Live price chart** - Real-time XLM/USD canvas chart with target price overlay
- **Time pill navigation** - Switch between past, live, and future market windows
- **Markets overview** - Browse all markets with sparkline charts and outcome badges
- **Trade receipts** - Share trade cards to X with one-tap image copy
- **Mobile-first** - Fully responsive with bottom trade bar and safe area support
- **Profile dashboard** - Track positions, P&L history, and trade stats

## Tech Stack

| Layer | Tech |
|-------|------|
| Frontend | React 18, Vite 5 |
| Charts | Custom canvas (LiveChart) + visx |
| Styling | Inline styles + CSS variables |
| Animations | Motion, CSS keyframes |
| Blockchain | Stellar Soroban (next phase) |
| Wallet | Freighter (next phase) |
| Oracle | Chainlink XLM/USD (next phase) |

## Project Structure

```
src/
  components/
    charts/       # LiveChart, PnlLineChart, AnimatedHistChart, tooltips
    common/       # Confetti, Toast
    layout/       # Header, MobileTradeBar, Sidebar
    market/       # TimePills, PriceStats, TradeForm, OrderBook
    markets/      # MarketsView (browse all markets)
    profile/      # ProfileView, stats, positions
    trade/        # ShareCardModal, trade receipts
    wallet/       # WalletButton
  contracts/      # Soroban integration layer (wallet, market, oracle, events)
  constants/      # Theme colors, design tokens
  hooks/          # usePriceStream, useWindowSize
  styles/         # Global CSS, animations
  utils/          # Formatting helpers
```

## Getting Started

```bash
npm install
npm run dev
```

Opens at `http://localhost:5173`

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server with HMR |
| `npm run build` | Production build to dist/ |
| `npm run preview` | Preview production build |

## Roadmap

- [x] Frontend - Component architecture, charts, responsive UI
- [x] Markets page - Browse, sparklines, resolved states
- [x] Contract integration layer - Wallet, market, oracle stubs
- [ ] **Soroban smart contracts** - On-chain market creation, betting, resolution
- [ ] **Freighter wallet** - Connect, sign, submit transactions
- [ ] **Chainlink oracle** - Live XLM/USD price feed for resolution
- [ ] **Testnet deployment** - End-to-end on Stellar testnet

## License

MIT
