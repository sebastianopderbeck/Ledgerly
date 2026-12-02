import { Box, Button, Chip, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import type { TradeDTO } from "@ledgerly/shared";
import { formatSignedUsdt } from "../format.js";
import {
  amountTone, TRADE_STATES, TRADES_COLUMNS, TRADES_TITLE, TRADING_COPY_NOTE, TRADING_RECENT_COUNT, showAllTradesLabel,
  tradeTitle, visibleTrades,
} from "../trading.js";
import { useIsMobile } from "../useIsMobile.js";
import { RecordCard, recordListSx } from "./RecordCard.js";
import { tapTargetSx } from "./tapTarget.js";

interface TradingTradesListProps {
  trades: TradeDTO[];
  expanded: boolean;
  onToggleExpanded: () => void;
}

interface TradeStateChipProps {
  trade: TradeDTO;
}

const NO_WRAP = { whiteSpace: "nowrap" } as const;

const TradeStateChip = ({ trade: { estado } }: TradeStateChipProps) => {
  const style = TRADE_STATES.get(estado);
  if (!style) return null;

  return <Chip size="small" label={style.label} color={style.color} variant={style.variant} />;
};

const TradeCard = ({ trade }: TradeStateChipProps) => {
  const { fecha, resultado } = trade;
  const highlights = [{ label: "Resultado", value: <Box component="span" sx={{ color: amountTone(resultado) }}>{formatSignedUsdt(resultado)}</Box> }];

  return <RecordCard title={tradeTitle(trade)} meta={fecha} badge={<TradeStateChip trade={trade} />} highlights={highlights} details={[]} />;
};

export const TradingTradesList = ({ trades, expanded, onToggleExpanded }: TradingTradesListProps) => {
  const isMobile = useIsMobile();
  const shown = visibleTrades(trades, expanded);
  const canExpand = !expanded && trades.length > TRADING_RECENT_COUNT;
  const showAll = canExpand && (
    <Button onClick={onToggleExpanded} sx={{ mt: 1, ...tapTargetSx }}>{showAllTradesLabel(trades.length)}</Button>
  );
  const note = <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>{TRADING_COPY_NOTE}</Typography>;
  const title = <Typography variant="h6" sx={{ mb: 1 }}>{TRADES_TITLE}</Typography>;

  if (isMobile) {
    const cards = shown.map((trade) => <TradeCard key={trade.id} trade={trade} />);
    return (
      <Box sx={{ mb: 3 }}>
        {title}
        <Box sx={recordListSx}>{cards}</Box>
        {showAll}
        {note}
      </Box>
    );
  }

  const [fecha, operacion, estado, resultado] = TRADES_COLUMNS;
  const rows = shown.map((trade) => (
    <TableRow key={trade.id}>
      <TableCell sx={NO_WRAP}>{trade.fecha}</TableCell>
      <TableCell sx={{ fontWeight: 600 }}>{tradeTitle(trade)}</TableCell>
      <TableCell><TradeStateChip trade={trade} /></TableCell>
      <TableCell align="right" sx={{ ...NO_WRAP, color: amountTone(trade.resultado) }}>{formatSignedUsdt(trade.resultado)}</TableCell>
    </TableRow>
  ));

  return (
    <Box sx={{ mb: 3 }}>
      {title}
      <TableContainer sx={{ overflowX: "auto" }}>
        <Table size="small" aria-label={TRADES_TITLE}>
          <TableHead>
            <TableRow>
              <TableCell>{fecha}</TableCell>
              <TableCell>{operacion}</TableCell>
              <TableCell>{estado}</TableCell>
              <TableCell align="right">{resultado}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>{rows}</TableBody>
        </Table>
      </TableContainer>
      {showAll}
      {note}
    </Box>
  );
};
