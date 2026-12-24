// "Partager sur WhatsApp": opens WhatsApp (app on phones, web on computers) with a ready message.

const SITE = "https://focusivoire.com/";

/** WhatsApp link with the message and the page address on its own line. */
export function whatsappLink(message, page) {
  const url = new URL(page, SITE).href;
  return `https://wa.me/?text=${encodeURIComponent(`${message}\n${url}`)}`;
}
