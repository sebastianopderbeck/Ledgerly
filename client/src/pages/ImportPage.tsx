import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Alert, Box, Button, CircularProgress, Typography } from "@mui/material";
import type { ImportResultUnionDTO } from "@ledgerly/shared";
import { useImportFile, useMarkMailNoticeSeen } from "../api/hooks.js";
import { useMe } from "../auth/useMe.js";
import { FileDropzone } from "../components/FileDropzone.js";
import { tradingImportMessage } from "../importSelection.js";
import { MailImportSection } from "../components/MailImportSection.js";
import { ImportedFilesSection } from "../components/ImportedFilesSection.js";
import { ReconciliationBanner } from "../components/ReconciliationBanner.js";
import { StatementReviewSection } from "../components/StatementReviewSection.js";

export const ImportPage = () => {
  const upload = useImportFile();
  const { data: me } = useMe();
  const { mutate: markMailNoticeSeen } = useMarkMailNoticeSeen();
  const isOwner = me?.isOwner === true;
  const [last, setLast] = useState<ImportResultUnionDTO | null>(null);
  const [lastFiles, setLastFiles] = useState<File[]>([]);

  useEffect(() => {
    if (isOwner) markMailNoticeSeen();
  }, [isOwner, markMailNoticeSeen]);

  const handleFiles = (files: File[]) => {
    setLastFiles(files);
    upload.mutate({ files }, { onSuccess: setLast });
  };

  const handleReplace = () => {
    if (lastFiles.length > 0) upload.mutate({ files: lastFiles, replace: true }, { onSuccess: setLast });
  };

  const focusStatement = last?.kind === "statement" ? last.statement : null;
  const mailSection = isOwner ? <MailImportSection /> : null;

  const replaceAction = (
    <Button color="inherit" size="small" onClick={handleReplace} disabled={upload.isPending}>
      Reemplazar
    </Button>
  );

  return (
    <>
      <FileDropzone onFiles={handleFiles} disabled={upload.isPending} />

      {upload.isPending && <Box sx={{ display: "flex", gap: 1, mb: 2 }}><CircularProgress size={20} /> Procesando…</Box>}
      {upload.isError && <Alert severity="error" sx={{ mb: 2 }}>{upload.error.message}</Alert>}

      {last && last.kind === "statement" && (
        <>
          <Alert
            severity={last.status === "duplicate" ? "info" : "success"}
            sx={{ mb: 2 }}
            action={last.status === "duplicate" ? replaceAction : undefined}
          >
            {last.status === "duplicate" ? "Ya estaba importado" : `Importado: ${last.transactionCount} movimientos`}
          </Alert>
          <ReconciliationBanner reconciliation={last.statement.reconciliation} />
        </>
      )}

      {last && last.kind === "coupon" && (
        <Alert
          severity={last.status === "duplicate" ? "info" : "success"}
          sx={{ mb: 2 }}
          action={last.status === "duplicate" ? replaceAction : undefined}
        >
          {last.status === "duplicate"
            ? "Ese cupón ya estaba importado"
            : `Importado: cuota ${last.coupon.cuotaNro} del crédito`}
        </Alert>
      )}

      {last && last.kind === "auto" && (
        <Alert
          severity={last.status === "duplicate" ? "info" : "success"}
          sx={{ mb: 2 }}
          action={last.status === "duplicate" ? replaceAction : undefined}
        >
          {last.status === "duplicate"
            ? "Ese cupón del auto ya estaba importado"
            : `Importado: cuota ${last.coupon.cuotaNro} del plan de auto`}
        </Alert>
      )}

      {last && last.kind === "payslip" && (
        <Alert
          severity={last.status === "duplicate" ? "info" : "success"}
          sx={{ mb: 2 }}
          action={last.status === "duplicate" ? replaceAction : undefined}
        >
          {last.status === "duplicate"
            ? "Ese recibo de sueldo ya estaba importado"
            : `Importado: recibo de ${last.payslip.periodo}`}
        </Alert>
      )}

      {last && last.kind === "trading" && (
        <Alert
          severity={last.status === "duplicate" ? "info" : "success"}
          sx={{ mb: 2 }}
          action={<Button color="inherit" size="small" component={RouterLink} to="/trading">Ver Trading</Button>}
        >
          {tradingImportMessage(last)}
        </Alert>
      )}

      {mailSection}
      <StatementReviewSection key={focusStatement?.id ?? "latest"} focusStatement={focusStatement} />

      <Typography variant="h6" component="h2" sx={{ mt: 4, mb: 2 }}>Archivos importados</Typography>
      <ImportedFilesSection />
    </>
  );
};
