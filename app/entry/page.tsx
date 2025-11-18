import Link from "next/link"
import Image from "next/image"
import { ArrowRight, Music } from "lucide-react"

export default function EntryPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-background via-background to-primary/5">
      <div className="w-full max-w-6xl">
        {/* Logo Header */}
        <div className="text-center mb-12">
          <div className="relative h-24 w-64 mx-auto mb-6">
            <Image
              src="/images/hollowvox-logo.png"
              alt="HOLLOWVOX"
              fill
              className="object-contain brightness-0 invert"
              priority
            />
          </div>
          <h1 className="text-4xl md:text-5xl font-bold font-orbitron mb-4 holographic-text">CHOOSE YOUR PATH</h1>
          <p className="text-muted-foreground text-lg">Enter The Hollow or explore our music on BandCoin</p>
        </div>

        {/* Two Column Layout */}
        <div className="grid md:grid-cols-2 gap-6">
          {/* The Hollow Entry */}
          <Link
            href="/hollow"
            className="group relative overflow-hidden rounded-2xl border-2 border-primary/20 bg-card/50 backdrop-blur-sm p-8 transition-all hover:border-primary hover:shadow-2xl hover:shadow-primary/20 hover:scale-105"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

            <div className="relative z-10 flex flex-col items-center justify-center min-h-[400px] text-center">
              <div className="mb-6 relative h-32 w-32">
                <Image
                  src="/images/hollowvox-logo.png"
                  alt="The Hollow"
                  fill
                  className="object-contain brightness-0 invert"
                />
              </div>

              <h2 className="text-3xl font-bold font-orbitron mb-4 group-hover:text-primary transition-colors">
                THE HOLLOW
              </h2>

              <p className="text-muted-foreground mb-6 max-w-sm">
                Access exclusive rewards, manage your HOLLOWVOX collectibles, and explore the digital frontier
              </p>

              <div className="flex items-center gap-2 text-primary font-semibold">
                <span>Enter The Hollow</span>
                <ArrowRight className="w-5 h-5 group-hover:translate-x-2 transition-transform" />
              </div>
            </div>

            <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          </Link>

          {/* BandCoin Profile */}
          <a
            href="https://www.bandcoin.io/artist/GDHJSO4ZGWQRKCUEAMRG3B2D7DAJCM3WCL32KBTRG2J7S7UM6WPRBYOY"
            target="_blank"
            rel="noopener noreferrer"
            className="group relative overflow-hidden rounded-2xl border-2 border-[#d4e157]/20 bg-card/50 backdrop-blur-sm p-8 transition-all hover:border-[#d4e157] hover:shadow-2xl hover:shadow-[#d4e157]/20 hover:scale-105"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-[#d4e157]/10 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

            <div className="relative z-10 flex flex-col items-center justify-center min-h-[400px] text-center">
              <div className="mb-6 relative h-32 w-32">
                <Image src="/images/bandcoin-logo.png" alt="BandCoin" fill className="object-contain" />
              </div>

              <h2 className="text-3xl font-bold font-orbitron mb-4 group-hover:text-[#d4e157] transition-colors">
                {"Hollowvox X BandCoin"}
              </h2>

              <p className="text-muted-foreground mb-6 max-w-sm">
                Discover HOLLOWVOX music, support our artists, and collect exclusive audio NFTs on BandCoin
              </p>

              <div className="flex items-center gap-2 text-[#d4e157] font-semibold">
                <Music className="w-5 h-5" />
                <span>Visit BandCoin</span>
                <ArrowRight className="w-5 h-5 group-hover:translate-x-2 transition-transform" />
              </div>
            </div>

            <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[#d4e157] to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          </a>
        </div>

        {/* Footer Note */}
        <p className="text-center text-sm text-muted-foreground mt-8">
          HOLLOWVOX - Bridging Music and Technology on Stellar
        </p>
      </div>
    </div>
  )
}
