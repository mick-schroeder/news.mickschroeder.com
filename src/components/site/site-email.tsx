// The support address, large, on every site's Help page. One inbox for all the
// sites: the subject says which one it's about. Static, and only stock Tailwind
// and shadcn colour classes, like SiteNetwork.
import { OWNER } from "./network"

interface Props {
  /** The site's name, as the email's subject; none on the main site. */
  subject?: string
}

export function SiteEmail({ subject }: Props) {
  const query = subject ? `?subject=${encodeURIComponent(subject)}` : ""
  return (
    <a
      href={`mailto:${OWNER.support}${query}`}
      className="mt-6 inline-block text-xl font-bold tracking-tight underline-offset-4 hover:text-primary hover:underline min-[360px]:text-2xl sm:text-4xl"
    >
      {OWNER.support}
    </a>
  )
}
