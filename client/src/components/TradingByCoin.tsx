import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import type { TradingCoinDTO } from "@ledgerly/shared";
import { formatSignedUsdt } from "../format.js";
import { amountTone, BY_COIN_COLUMNS, BY_COIN_TITLE } from "../trading.js";
import { useIsMobile } from "../useIsMobile.js";
import { RecordCard, recordListSx } from "./RecordCard.js";

interface TradingByCoinProps {
  coins: TradingCoinDTO[];
}

interface CoinCardProps {
  coin: TradingCoinDTO;
}

const NO_WRAP = { whiteSpace: "nowrap" } as const;

const CoinCard = ({ coin }: CoinCardProps) => {
  const { moneda, trades, ganados, resultadoTrades, costos, total } = coin;
  const highlights = [
    { label: "Total", value: <Box component="span" sx={{ color: amountTone(total) }}>{formatSignedUsdt(total)}</Box> },
    { label: "Trades", value: `${trades}` },
  ];
  const details = [
    { label: "Ganados", value: `${ganados}` },
    { label: "Resultado trades", value: formatSignedUsdt(resultadoTrades) },
    { label: "Comisiones + funding", value: formatSignedUsdt(costos) },
  ];

  return <RecordCard title={moneda} highlights={highlights} details={details} />;
};

export const TradingByCoin = ({ coins }: TradingByCoinProps) => {
  const isMobile = useIsMobile();
  const title = <Typography variant="h6" sx={{ mb: 1 }}>{BY_COIN_TITLE}</Typography>;

  if (isMobile) {
    const cards = coins.map((coin) => <CoinCard key={coin.moneda} coin={coin} />);
    return (
      <Box sx={{ mb: 3 }}>
        {title}
        <Box sx={recordListSx}>{cards}</Box>
      </Box>
    );
  }

  const [moneda, ...numericColumns] = BY_COIN_COLUMNS;
  const headers = numericColumns.map((label) => <TableCell key={label} align="right">{label}</TableCell>);
  const rows = coins.map(({ moneda: coin, trades, ganados, resultadoTrades, costos, total }) => (
    <TableRow key={coin}>
      <TableCell sx={{ fontWeight: 600 }}>{coin}</TableCell>
      <TableCell align="right">{trades}</TableCell>
      <TableCell align="right">{ganados}</TableCell>
      <TableCell align="right" sx={NO_WRAP}>{formatSignedUsdt(resultadoTrades)}</TableCell>
      <TableCell align="right" sx={NO_WRAP}>{formatSignedUsdt(costos)}</TableCell>
      <TableCell align="right" sx={{ ...NO_WRAP, color: amountTone(total), fontWeight: 600 }}>{formatSignedUsdt(total)}</TableCell>
    </TableRow>
  ));

  return (
    <Box sx={{ mb: 3 }}>
      {title}
      <TableContainer sx={{ overflowX: "auto" }}>
        <Table size="small" aria-label={BY_COIN_TITLE}>
          <TableHead>
            <TableRow>
              <TableCell>{moneda}</TableCell>
              {headers}
            </TableRow>
          </TableHead>
          <TableBody>{rows}</TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};
