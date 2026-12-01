export class IngestionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IngestionError";
  }
}

export class NoTextError extends IngestionError {
  constructor() {
    super("No se pudo extraer texto del PDF (¿escaneado o corrupto?)");
    this.name = "NoTextError";
  }
}

export class UnsupportedFormatError extends IngestionError {
  constructor() {
    super("Formato de resumen no reconocido");
    this.name = "UnsupportedFormatError";
  }
}

export class NoTransactionsError extends IngestionError {
  constructor() {
    super("No se encontraron movimientos en el resumen");
    this.name = "NoTransactionsError";
  }
}

export class InvalidStatementDatesError extends IngestionError {
  constructor() {
    super("El resumen tiene movimientos con fechas inválidas o fuera de su período");
    this.name = "InvalidStatementDatesError";
  }
}

export class InvalidCouponError extends IngestionError {
  constructor() {
    super("El cupón tiene un formato inesperado");
    this.name = "InvalidCouponError";
  }
}

export class InvalidAutoCouponError extends IngestionError {
  constructor() {
    super("El cupón del plan de auto tiene un formato inesperado");
    this.name = "InvalidAutoCouponError";
  }
}

export class InvalidPayslipError extends IngestionError {
  constructor() {
    super("El recibo de sueldo tiene un formato inesperado");
    this.name = "InvalidPayslipError";
  }
}

export class EncryptedPdfError extends IngestionError {
  constructor() {
    super("El PDF está protegido con contraseña");
    this.name = "EncryptedPdfError";
  }
}

export class OcrUnavailableError extends IngestionError {
  constructor() {
    super("La lectura de imágenes sólo funciona en macOS");
    this.name = "OcrUnavailableError";
  }
}

export class UnsupportedImageFormatError extends IngestionError {
  constructor() {
    super("Mandá la imagen como JPG o PNG");
    this.name = "UnsupportedImageFormatError";
  }
}

export class OcrFailedError extends IngestionError {
  constructor() {
    super("No se pudo leer el texto de la imagen");
    this.name = "OcrFailedError";
  }
}

export class UnreadableImageError extends IngestionError {
  constructor() {
    super("La imagen está dañada o no se puede leer");
    this.name = "UnreadableImageError";
  }
}

export class ImageTooLargeError extends IngestionError {
  constructor() {
    super("La imagen es demasiado grande para leerla");
    this.name = "ImageTooLargeError";
  }
}

export class UnrecognizedCouponImageError extends IngestionError {
  constructor() {
    super("No se reconoció la captura del cupón");
    this.name = "UnrecognizedCouponImageError";
  }
}

export class CouponImageTotalsError extends IngestionError {
  constructor() {
    super("Los montos leídos no cierran con el total pagado");
    this.name = "CouponImageTotalsError";
  }
}

export class MissingPreviousCouponError extends IngestionError {
  constructor() {
    super("Importá primero un cupón PDF del préstamo");
    this.name = "MissingPreviousCouponError";
  }
}

export class CouponImageMismatchError extends IngestionError {
  constructor() {
    super("La cuota, el vencimiento o el total en UVA no coinciden con los cupones anteriores");
    this.name = "CouponImageMismatchError";
  }
}
