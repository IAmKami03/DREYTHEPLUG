import { SiWhatsapp } from "react-icons/si";
import { site, whatsappLink } from "~/lib/site";

export function WhatsAppButton({
  message = "Hi Dreytheplug, I have a question.",
}: {
  message?: string;
}) {
  return (
    <a
      href={whatsappLink(site.whatsappNumber, message)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
      className="fixed right-4 bottom-4 z-40 inline-flex size-14 items-center justify-center rounded-full bg-whatsapp text-white shadow-lg transition-transform hover:scale-105 sm:right-6 sm:bottom-6"
    >
      <SiWhatsapp className="size-7" aria-hidden="true" />
    </a>
  );
}
