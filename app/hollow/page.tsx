import { Suspense } from "react"
import { BalanceChecker } from "@/components/balance-checker"
import { ActionTokenSection } from "@/components/action-token-section"
import { HomeTokenStats } from "@/components/home-token-stats"
import { ProjectsGrid } from "@/components/projects-grid"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import Image from "next/image"

export default function HollowPage() {
  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-primary/5 via-background to-background" />
        <div className="glitch-overlay" />

        <div className="container relative z-10 py-24 md:py-32">
          <div className="flex flex-col items-center text-center space-y-8">
            <div className="relative h-32 w-full max-w-2xl">
              <Image
                src="/images/hollowvox-logo.png"
                alt="HOLLOWVOX"
                fill
                className="object-contain brightness-0 invert"
                priority
              />
            </div>

            <h1 className="text-5xl md:text-7xl lg:text-8xl font-bold font-orbitron tracking-wider holographic-text">
              THE HOLLOW
            </h1>

            <p className="text-xl md:text-2xl text-muted-foreground max-w-3xl leading-relaxed">
              Welcome to The Hollow, the official sanctuary for Hollowers. Access exclusive rewards, manage your
              HOLLOWVOX collectibles, and dive deep into the lore. Your journey into the digital frontier starts here.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 pt-4">
              <Button
                asChild
                size="lg"
                className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
              >
                <Link href="/tracker">$HOLLOWVOX Tracker</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Projects Section */}
      <section className="container py-16">
        <ProjectsGrid maxItems={6} />
      </section>

      {/* Token Stats Section */}
      <section className="container py-16">
        <Suspense
          fallback={
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            </div>
          }
        >
          <HomeTokenStats />
        </Suspense>
      </section>

      {/* Balance Checker Section */}
      <section className="container py-16">
        <BalanceChecker />
      </section>

      {/* Action Token Section */}
      <section className="container py-16">
        <Suspense
          fallback={
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            </div>
          }
        >
          <ActionTokenSection />
        </Suspense>
      </section>
    </div>
  )
}
