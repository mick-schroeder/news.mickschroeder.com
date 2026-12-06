import type { ReactNode } from "react"
import { ExternalLink } from "@/components/external-link"
import { SourceIcon } from "@/components/source-icon"
import { TagBadge } from "@/components/tag-badge"
import { TierBadge } from "@/components/tier-badge"
import { Skeleton } from "@/components/ui/skeleton"
import type { Source, Tag, TierInfo } from "@/lib/shuffle"
import { hostOf } from "@/lib/utils"

/** A source, large. While loading, a skeleton stands in and the actions stay. */
export function SourceCard({
  source,
  tier,
  tags = [],
  loading = false,
  children,
}: {
  source?: Omit<Source, "similar">
  tier?: TierInfo | undefined
  /** The source's tags to show. */
  tags?: Tag[]
  loading?: boolean
  /** Actions, under the source. */
  children?: ReactNode
}) {
  const shown = !loading && source && tier
  return (
    <div className="flex flex-col gap-5">
      <div className="flex min-h-20 items-center gap-4">
        {shown ? (
          <>
            <SourceIcon source={source} className="size-14 sm:size-20" />
            <div className="min-w-0 flex-1">
              <h2 className="font-heading text-3xl leading-none font-extrabold tracking-[-0.05em] text-balance sm:text-5xl">
                <a
                  href={`/sources/${source.id}/`}
                  className="hover:text-primary"
                >
                  {source.title}
                </a>
              </h2>
              <ExternalLink
                href={source.url}
                className="mt-1 inline-block text-muted-foreground hover:text-foreground"
              >
                {hostOf(source.url)}
              </ExternalLink>
            </div>
            <TierBadge tier={tier} className="size-10" />
          </>
        ) : (
          <>
            <Skeleton className="size-14 shrink-0 sm:size-20" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-8 w-3/5 sm:h-11" />
              <Skeleton className="h-4 w-28" />
            </div>
          </>
        )}
      </div>
      {/* Two lines tall, so the actions hold still between most picks. */}
      <div className="min-h-14 text-lg">
        {shown ? (
          <p className="text-pretty">{source.description}</p>
        ) : (
          <div className="space-y-2 py-1">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        )}
      </div>
      <ul className="flex min-h-5 flex-wrap gap-1.5">
        {shown &&
          tags.map((tag) => (
            <li key={tag.id}>
              <TagBadge tag={tag} />
            </li>
          ))}
      </ul>
      {children && <div className="flex gap-2">{children}</div>}
    </div>
  )
}
