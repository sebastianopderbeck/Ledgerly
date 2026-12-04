import { useMemo, type ChangeEvent, type MouseEvent } from "react";
import {
  Alert, Box, Button, Divider, IconButton, List, ListItem, ListItemText, MenuItem, TextField, ToggleButton,
  ToggleButtonGroup, Typography,
} from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import {
  INVESTMENT_CLASS_LABELS, investmentClassSchema, isInstrumentAsset, type Currency, type InstrumentOptionDTO,
  type ManualAssetDTO, type ManualAssetType,
} from "@ledgerly/shared";
import { formatMoney } from "../format.js";
import { quoteHint, unitLabel } from "../instruments.js";
import { movementRows } from "../investmentForms.js";
import {
  ASSET_NAME_MAX_LENGTH, ASSET_ORIGIN_LABELS, ASSET_ORIGINS, ASSET_TYPE_LABELS, ASSET_TYPES, isAssetOrigin, isAssetType,
  isCurrency, valuationsNewestFirst, type AssetRequest,
} from "../netWorth.js";
import { useIsMobile } from "../useIsMobile.js";
import { InstrumentField } from "./InstrumentField.js";
import { QuantityField } from "./QuantityField.js";
import { ResponsiveSheet } from "./ResponsiveSheet.js";
import { iconTapTargetSx, tapTargetSx } from "./tapTarget.js";
import { useManualAssetForm } from "./useManualAssetForm.js";

interface ManualAssetEditorProps {
  open: boolean;
  asset: ManualAssetDTO | null;
  today: string;
  yearStart: string;
  presetTipo?: ManualAssetType;
  error: string | null;
  saving: boolean;
  onClose: () => void;
  onSave: (request: AssetRequest) => void;
  onDelete: () => void;
  onDeleteValuation: (fecha: string) => void;
  onDeleteMovement: (movementId: string) => void;
}

type ManualAssetFormProps = Omit<ManualAssetEditorProps, "open" | "onClose">;

interface ValuationHistoryProps {
  asset: ManualAssetDTO;
  deletable: boolean;
  onDeleteValuation: (fecha: string) => void;
}

interface MovementHistoryProps {
  asset: ManualAssetDTO;
  onDeleteMovement: (movementId: string) => void;
}

const VALUE_LABELS: Record<Currency, string> = { ARS: "Valor en pesos", USD: "Valor en dólares" };

const DATE_HELPER = "Si cambiás el valor se guarda una valuación con esta fecha; con la fecha de una existente, la corrige.";

const typeOptions = ASSET_TYPES.map((tipo) => <MenuItem key={tipo} value={tipo}>{ASSET_TYPE_LABELS[tipo]}</MenuItem>);

const classOptions = investmentClassSchema.options.map((clase) => (
  <MenuItem key={clase} value={clase}>{INVESTMENT_CLASS_LABELS[clase]}</MenuItem>
));

const originButtons = ASSET_ORIGINS.map((origen) => (
  <ToggleButton key={origen} value={origen} sx={tapTargetSx}>{ASSET_ORIGIN_LABELS[origen]}</ToggleButton>
));

const FORM_SX = { display: "grid", gap: 2.5, pt: 1 };
const PAIR_SX = { display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } };
const SINGLE_SX = { display: "grid" };
const LIST_SECTION_SX = { display: "grid", gap: 1 };
const DETAIL_TEXT_PROPS = { variant: "caption", color: "text.secondary" } as const;

const MovementHistory = ({ asset, onDeleteMovement }: MovementHistoryProps) => {
  const rows = movementRows([asset], asset.id).map(({ id, label, detalle, deleteLabel }) => (
    <ListItem
      key={id}
      disableGutters
      secondaryAction={(
        <IconButton edge="end" aria-label={deleteLabel} onClick={() => onDeleteMovement(id)} sx={iconTapTargetSx}>
          <DeleteOutlineIcon />
        </IconButton>
      )}
    >
      <ListItemText primary={label} secondary={detalle} slotProps={{ secondary: DETAIL_TEXT_PROPS }} />
    </ListItem>
  ));

  return (
    <Box sx={LIST_SECTION_SX}>
      <Divider />
      <Typography variant="subtitle2">Aportes y retiros</Typography>
      <List dense disablePadding aria-label="aportes y retiros">{rows}</List>
    </Box>
  );
};

const ValuationHistory = ({ asset, deletable, onDeleteValuation }: ValuationHistoryProps) => {
  const rows = valuationsNewestFirst(asset).map(({ fecha, monto }) => (
    <ListItem
      key={fecha}
      disableGutters
      secondaryAction={deletable && (
        <IconButton
          edge="end"
          aria-label={`borrar valuación del ${fecha}`}
          onClick={() => onDeleteValuation(fecha)}
          sx={iconTapTargetSx}
        >
          <DeleteOutlineIcon />
        </IconButton>
      )}
    >
      <ListItemText primary={`${fecha} · ${formatMoney(monto, asset.moneda)}`} />
    </ListItem>
  ));

  return (
    <Box sx={LIST_SECTION_SX}>
      <Divider />
      <Typography variant="subtitle2">Valuaciones</Typography>
      <List dense disablePadding aria-label="valuaciones">{rows}</List>
    </Box>
  );
};

const ManualAssetForm = ({
  asset, today, yearStart, presetTipo, error, saving, onSave, onDelete, onDeleteValuation, onDeleteMovement,
}: ManualAssetFormProps) => {
  const dates = useMemo(() => ({ today, yearStart }), [today, yearStart]);
  const {
    draft, setNombre, setTipo, setMoneda, setMonto, setFecha, setClase, setOrigen, setInstrumento, setCantidad,
    setCantidadInicial, instrumentOptions, optionsLoading, quote, quoteError, quantityText, request,
  } = useManualAssetForm(asset, dates, presetTipo);
  const isMobile = useIsMobile();
  const editing = asset !== null;
  const trackedAsset = asset !== null && isInstrumentAsset(asset) ? asset : null;
  const isInvestment = draft.tipo === "inversion";
  const typeRowSx = isInvestment ? PAIR_SX : SINGLE_SX;
  const originOrientation = isMobile ? "vertical" : "horizontal";

  const changeNombre = (event: ChangeEvent<HTMLInputElement>) => setNombre(event.target.value);
  const changeTipo = (event: ChangeEvent<HTMLInputElement>) => {
    if (isAssetType(event.target.value)) setTipo(event.target.value);
  };
  const changeMoneda = (_event: MouseEvent<HTMLElement>, value: unknown) => {
    if (isCurrency(value)) setMoneda(value);
  };
  const changeMonto = (event: ChangeEvent<HTMLInputElement>) => setMonto(event.target.value);
  const changeFecha = (event: ChangeEvent<HTMLInputElement>) => setFecha(event.target.value);
  const changeClase = (event: ChangeEvent<HTMLInputElement>) => {
    const parsed = investmentClassSchema.safeParse(event.target.value);
    if (parsed.success) setClase(parsed.data);
  };
  const changeOrigen = (_event: MouseEvent<HTMLElement>, value: unknown) => {
    if (isAssetOrigin(value)) setOrigen(value);
  };
  const changeInstrumento = (value: InstrumentOptionDTO | null) => setInstrumento(value);
  const changeCantidadInicial = (event: ChangeEvent<HTMLInputElement>) => setCantidadInicial(event.target.value);
  const save = () => {
    if (request) onSave(request);
  };

  const currencyHint = editing && (
    <Typography variant="caption" color="text.secondary">La moneda no se puede cambiar</Typography>
  );
  const errorAlert = error && <Alert severity="error">{error}</Alert>;
  const deleteButton = editing && (
    <Button fullWidth color="error" onClick={onDelete} sx={tapTargetSx}>Borrar</Button>
  );
  const history = asset && asset.valuaciones.length > 1 && (
    <ValuationHistory asset={asset} deletable={trackedAsset === null} onDeleteValuation={onDeleteValuation} />
  );
  const movements = asset && asset.movimientos.length > 0 && (
    <MovementHistory asset={asset} onDeleteMovement={onDeleteMovement} />
  );
  const classField = isInvestment && (
    <TextField select label="Clase" value={draft.clase ?? ""} onChange={changeClase} fullWidth>
      {classOptions}
    </TextField>
  );
  const instrumentField = isInvestment && (trackedAsset !== null || (!editing && draft.clase !== null)) && (
    <InstrumentField
      options={trackedAsset ? [] : instrumentOptions}
      value={trackedAsset ? { ticker: trackedAsset.instrumento.ticker, fuente: trackedAsset.instrumento.fuente } : draft.instrumento}
      loading={optionsLoading}
      disabled={trackedAsset !== null}
      onChange={changeInstrumento}
    />
  );
  const quantityField = !editing && draft.instrumento !== null && (
    <QuantityField
      value={quantityText}
      unit={unitLabel(draft.instrumento.fuente, draft.instrumento.ticker)}
      hint={quote ? quoteHint(quote, draft.moneda) : ""}
      error={quoteError}
      onChange={setCantidad}
    />
  );
  const initialQuantityField = trackedAsset !== null && trackedAsset.instrumento.cantidadInicial > 0 && (
    <TextField
      label="Cantidad inicial"
      value={draft.cantidadInicial}
      onChange={changeCantidadInicial}
      fullWidth
      slotProps={{ htmlInput: { inputMode: "decimal" } }}
    />
  );
  const dateHelper = editing && (
    <Typography variant="caption" color="text.secondary">{DATE_HELPER}</Typography>
  );
  const valueFields = trackedAsset === null && (
    <>
      <Box sx={PAIR_SX}>
        <TextField
          type="date"
          label="Fecha de valuación"
          value={draft.fecha}
          onChange={changeFecha}
          fullWidth
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: today } }}
        />
        <TextField
          label={VALUE_LABELS[draft.moneda]}
          value={draft.monto}
          onChange={changeMonto}
          fullWidth
          slotProps={{ htmlInput: { inputMode: "decimal" } }}
        />
      </Box>
      {dateHelper}
      {quantityField}
    </>
  );
  const originField = isInvestment && !editing && (
    <ToggleButtonGroup
      exclusive
      fullWidth
      orientation={originOrientation}
      aria-label="origen"
      value={draft.origen}
      onChange={changeOrigen}
    >
      {originButtons}
    </ToggleButtonGroup>
  );

  return (
    <Box sx={FORM_SX}>
      <TextField
        label="Nombre"
        value={draft.nombre}
        onChange={changeNombre}
        fullWidth
        slotProps={{ htmlInput: { maxLength: ASSET_NAME_MAX_LENGTH } }}
      />
      <Box sx={typeRowSx}>
        <TextField select label="Tipo" value={draft.tipo} onChange={changeTipo} fullWidth>
          {typeOptions}
        </TextField>
        {classField}
      </Box>
      {instrumentField}
      <Box>
        <ToggleButtonGroup
          exclusive
          fullWidth
          aria-label="moneda"
          value={draft.moneda}
          onChange={changeMoneda}
          disabled={editing}
        >
          <ToggleButton value="ARS" sx={tapTargetSx}>Pesos</ToggleButton>
          <ToggleButton value="USD" sx={tapTargetSx}>Dólares</ToggleButton>
        </ToggleButtonGroup>
        {currencyHint}
      </Box>
      {originField}
      {valueFields}
      {initialQuantityField}
      {errorAlert}
      <Box sx={{ display: "flex", gap: 1 }}>
        {deleteButton}
        <Button fullWidth variant="contained" disabled={!request || saving} onClick={save} sx={tapTargetSx}>
          Guardar
        </Button>
      </Box>
      {history}
      {movements}
    </Box>
  );
};

export const ManualAssetEditor = ({
  open, asset, today, yearStart, presetTipo, error, saving, onClose, onSave, onDelete, onDeleteValuation, onDeleteMovement,
}: ManualAssetEditorProps) => {
  const title = asset ? "Editar activo" : "Nuevo activo";

  return (
    <ResponsiveSheet open={open} onClose={onClose} title={title} maxWidth="sm">
      <ManualAssetForm
        key={asset?.id ?? `nuevo-${presetTipo ?? "libre"}`}
        asset={asset}
        today={today}
        yearStart={yearStart}
        presetTipo={presetTipo}
        error={error}
        saving={saving}
        onSave={onSave}
        onDelete={onDelete}
        onDeleteValuation={onDeleteValuation}
        onDeleteMovement={onDeleteMovement}
      />
    </ResponsiveSheet>
  );
};
