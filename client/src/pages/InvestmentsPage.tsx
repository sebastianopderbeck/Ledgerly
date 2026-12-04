import { Alert, Box, Button, CircularProgress, Stack, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import AddIcon from "@mui/icons-material/Add";
import type { ManualAssetDTO } from "@ledgerly/shared";
import { ChartCard } from "../components/charts/ChartCard.js";
import { InvestmentBridgeChart } from "../components/charts/InvestmentBridgeChart.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { FiltersBar, type FilterField } from "../components/FiltersBar.js";
import { InvestmentClassSection } from "../components/InvestmentClassSection.js";
import { InvestmentFundingCard } from "../components/InvestmentFundingCard.js";
import { InvestmentKpiCards } from "../components/InvestmentKpiCards.js";
import { InvestmentMovementSheet } from "../components/InvestmentMovementSheet.js";
import { InvestmentValueSheet } from "../components/InvestmentValueSheet.js";
import { ManualAssetEditor } from "../components/ManualAssetEditor.js";
import { PendingPriceSnackbar } from "../components/PendingPriceSnackbar.js";
import { MotionBox } from "../components/motion/motion.js";
import { staggerContainer } from "../components/motion/variants.js";
import { tapTargetSx } from "../components/tapTarget.js";
import { useManualAssetEditor } from "../components/useManualAssetEditor.js";
import { formatMoney } from "../format.js";
import { AUTOMATIC_VALUE_HINT } from "../instruments.js";
import { useInvestmentsPage, type InvestmentsPageState } from "./useInvestmentsPage.js";

interface InvestmentsHeaderProps {
  canRecord: boolean;
  canRecordValue: boolean;
  onAddMovement: () => void;
  onAddValue: () => void;
  onAddInvestment: () => void;
}

interface InvestmentsContentProps {
  page: InvestmentsPageState;
  onEditAsset: (assetId: string) => void;
}

const FIELDS: FilterField[] = ["year", "currency"];
const INTRO = "Con cuánto empezaste, cuánto pusiste y cuánto rindió lo que invertís en bonos, acciones y cripto.";
const EMPTY_TEXT = "Anotá con cuánto empezaste el año en cada tipo y empezá a registrar tus aportes.";
const NO_VALUES_TEXT = "No hay valores anotados en este período.";
const FOOTNOTE_TAIL = "Rendimiento simple: ganancia sobre lo que tenías más lo que pusiste.";

const headerSx: SxProps<Theme> = { alignItems: { xs: "stretch", md: "center" }, gap: 2, mb: 3 };
const actionsSx: SxProps<Theme> = { gap: 1, ml: { md: "auto" }, flexWrap: { xs: "wrap", md: "nowrap" }, flexShrink: 0 };
const gridSx: SxProps<Theme> = { display: "grid", gridTemplateColumns: { xs: "1fr", md: "1.2fr 1fr" }, gap: 2, mb: 3 };

const deleteMessage = (asset: ManualAssetDTO | null): string =>
  (asset ? `¿Borrar «${asset.nombre}» con sus valores, aportes y retiros? Esta acción no se puede deshacer.` : "");

const InvestmentsHeader = ({
  canRecord, canRecordValue, onAddMovement, onAddValue, onAddInvestment,
}: InvestmentsHeaderProps) => {
  const automaticValueHint = canRecord && !canRecordValue && (
    <Typography variant="caption" color="text.secondary">{AUTOMATIC_VALUE_HINT}</Typography>
  );

  return (
    <Stack direction={{ xs: "column", md: "row" }} sx={headerSx}>
      <Typography variant="body2" color="text.secondary">{INTRO}</Typography>
      <Stack direction={{ xs: "column", sm: "row" }} sx={actionsSx}>
        <Button variant="contained" disabled={!canRecord} onClick={onAddMovement} sx={tapTargetSx}>Anotar aporte</Button>
        <Button variant="outlined" disabled={!canRecordValue} onClick={onAddValue} sx={tapTargetSx}>Anotar valor</Button>
        <Button variant="outlined" startIcon={<AddIcon />} onClick={onAddInvestment} sx={tapTargetSx}>Agregar inversión</Button>
      </Stack>
      {automaticValueHint}
    </Stack>
  );
};

const InvestmentsContent = ({ page, onEditAsset }: InvestmentsContentProps) => {
  const { data, isLoading, error, assets, currency, today, funding, steps, inflacion, yearOptions, openValue } = page;

  const filters = <FiltersBar fields={FIELDS} yearOptions={yearOptions} />;

  if (isLoading) return <CircularProgress />;
  if (error) {
    return (
      <>
        {filters}
        <Alert severity="error">{error.message}</Alert>
      </>
    );
  }
  if (!data) return <Typography color="text.secondary">{EMPTY_TEXT}</Typography>;
  if (data.clases.length === 0) {
    return (
      <>
        {filters}
        <Typography color="text.secondary">{NO_VALUES_TEXT}</Typography>
      </>
    );
  }

  const footnote = `Valuado con dólar MEP (${formatMoney(data.mep.valor, "ARS")} al ${data.mep.fecha}). ${FOOTNOTE_TAIL}`;
  const fundingCard = funding && <InvestmentFundingCard summary={funding} />;

  return (
    <>
      {filters}
      <InvestmentKpiCards total={data.total} currency={currency} inflacion={inflacion} />
      <MotionBox variants={staggerContainer} initial="hidden" animate="visible" sx={gridSx}>
        <ChartCard title="Cómo llegaste a lo que tenés">
          <InvestmentBridgeChart steps={steps} currency={currency} />
        </ChartCard>
        {fundingCard}
      </MotionBox>
      <InvestmentClassSection
        clases={data.clases}
        total={data.total}
        assets={assets}
        currency={currency}
        desde={data.desde}
        today={today}
        onEditAsset={onEditAsset}
        onAddValue={openValue}
      />
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>{footnote}</Typography>
    </>
  );
};

export const InvestmentsPage = () => {
  const page = useInvestmentsPage();
  const {
    assets, today, yearStart, movementOpen, valueTarget, canRecordValue, priceNotice, openMovement, closeMovement,
    openValue, closeValue,
  } = page;
  const {
    open, asset, presetTipo, error, saving, pendingDelete,
    openNewInvestment, openEdit, close, save, askDelete, cancelDelete, confirmDelete, deleteValuation, deleteMovement,
  } = useManualAssetEditor(assets, priceNotice.notify);
  const addValue = () => openValue();

  return (
    <>
      <InvestmentsHeader
        canRecord={assets.length > 0}
        canRecordValue={canRecordValue}
        onAddMovement={openMovement}
        onAddValue={addValue}
        onAddInvestment={openNewInvestment}
      />
      <Box>
        <InvestmentsContent page={page} onEditAsset={openEdit} />
      </Box>
      <InvestmentMovementSheet
        open={movementOpen}
        assets={assets}
        today={today}
        onClose={closeMovement}
        onSaved={priceNotice.notify}
      />
      <InvestmentValueSheet open={valueTarget.open} assets={assets} assetId={valueTarget.assetId} today={today} onClose={closeValue} />
      <ManualAssetEditor
        open={open}
        asset={asset}
        today={today}
        yearStart={yearStart}
        presetTipo={presetTipo}
        error={error}
        saving={saving}
        onClose={close}
        onSave={save}
        onDelete={askDelete}
        onDeleteValuation={deleteValuation}
        onDeleteMovement={deleteMovement}
      />
      <PendingPriceSnackbar open={priceNotice.open} onClose={priceNotice.close} />
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Borrar inversión"
        message={deleteMessage(pendingDelete)}
        confirmLabel="Borrar"
        onConfirm={confirmDelete}
        onClose={cancelDelete}
      />
    </>
  );
};
