// Validaciones compartidas de los formularios de Personas
// RUDE del SIE: 15 o 16 caracteres: números y a veces una letra al final (808600372022788A)
export const PATRON_RUDE = /^\d{8,19}[\dA-Z]$/i;
export const PATRON_CI = /^\d{5,10}(-[0-9A-Za-z]{1,3})?$/; // CI boliviano con complemento opcional
export const PATRON_TELEFONO = /^(\d{7,8})?$/; // opcional: fijo (7) o celular (8)
export const PATRON_EMAIL = /^([^\s@]+@[^\s@]+\.[^\s@]+)?$/; // opcional
