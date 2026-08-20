import Image from "next/image"
import Link from "next/link"

export function BrandMark({ compact = false, inverse = false }: { compact?: boolean; inverse?: boolean }) {
  return (
    <Link
      href="/"
      aria-label="МИКРО-ПОРТ — на главную"
      className="group inline-flex items-center rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
    >
      <span className={compact ? "sm:hidden" : "hidden"} aria-hidden="true">
        <Image
          src="/brand/mikro-port-mark.png"
          alt=""
          width={1120}
          height={1021}
          sizes="40px"
          className="h-10 w-auto transition-transform duration-300 group-hover:-translate-y-0.5"
        />
      </span>
      <span
        className={`${compact ? "hidden sm:flex" : "flex"} items-center transition-transform duration-300 group-hover:-translate-y-0.5 ${
          inverse
            ? "rounded-2xl border border-background/18 bg-background px-4 py-3 shadow-[0_16px_36px_-24px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.85)]"
            : ""
        }`}
      >
        <Image
          src="/brand/mikro-port-logo.png"
          alt=""
          width={1934}
          height={423}
          sizes={inverse ? "240px" : "180px"}
          className={inverse ? "h-10 w-auto sm:h-11" : "h-8 w-auto lg:h-9"}
        />
      </span>
    </Link>
  )
}
