"use client";

import { useRef, useState, useEffect } from "react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";

interface SpotlightHeroProps {
  title: string;
  titleHighlight: string;
  desc: string;
  primaryBtnText: string;
  secondaryBtnText: string;
  primaryBtnLink: string;
  secondaryBtnLink: string;
  hiddenTitle?: string;
  hiddenTitleHighlight?: string;
}

export function SpotlightHero({
  title,
  titleHighlight,
  desc,
  primaryBtnText,
  secondaryBtnText,
  primaryBtnLink,
  secondaryBtnLink,
  hiddenTitle,
  hiddenTitleHighlight,
}: SpotlightHeroProps) {
  const [mousePosition, setMousePosition] = useState({ x: -1000, y: -1000 });
  const containerRef = useRef<HTMLDivElement>(null);
  const [isHovering, setIsHovering] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    document.body.style.overflowX = "hidden";
    setIsMounted(true);
    return () => {
      document.body.style.overflowX = "";
    };
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isHovering) setIsHovering(true);
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setMousePosition({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const handleMouseEnter = () => setIsHovering(true);
  const handleMouseLeave = () => setIsHovering(false);

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const touch = e.touches[0];
    const rect = containerRef.current.getBoundingClientRect();
    setMousePosition({
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top,
    });
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    setIsHovering(true);
    handleTouchMove(e);
  };
  
  const handleTouchEnd = () => setIsHovering(false);

  const content = (isMask: boolean) => (
    <div className="flex flex-col items-center text-center w-full max-w-5xl mx-auto px-4 z-30">
      <h1 className={`text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight mb-6 leading-[1.1] ${isMask ? 'text-white dark:text-black' : ''}`}>
        {isMask ? (hiddenTitle || "HELLO, THIS IS") : title}
        <br />
        <span className={isMask ? "text-white dark:text-black font-black tracking-widest" : "bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent"}>
          {isMask ? (hiddenTitleHighlight || "PLANFLOW") : titleHighlight}
        </span>
      </h1>
      <p className={`text-lg sm:text-xl max-w-xl leading-relaxed ${isMask ? 'opacity-0' : 'text-muted-foreground'}`}>
        {desc}
      </p>
    </div>
  );

  return (
    <section 
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onTouchMove={handleTouchMove}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center overflow-hidden cursor-crosshair bg-background/50"
      style={{
        width: '100vw',
        position: 'relative',
        left: '50%',
        right: '50%',
        marginLeft: '-50vw',
        marginRight: '-50vw'
      }}
    >
      {/* Base Pattern */}
      <div className="absolute inset-0 z-0 flex flex-col overflow-hidden opacity-[0.03] dark:opacity-[0.05] pointer-events-none select-none" aria-hidden="true">
        {Array.from({ length: 15 }).map((_, i) => (
          <div 
            key={i} 
            className="whitespace-nowrap text-[4vw] sm:text-[2.5vw] font-bold leading-[2.5] tracking-[1em] sm:tracking-[1.5em] text-foreground uppercase"
            style={{ marginLeft: i % 2 === 0 ? '-10vw' : '0vw' }}
          >
            {Array(20).fill("PLANFLOW").join(" ")}
          </div>
        ))}
      </div>

      {/* Base Layer */}
      <div className="relative z-10 w-full flex items-center justify-center pointer-events-none">
        {content(false)}
      </div>

      {/* Mask Layer */}
      {isMounted && (
        <div 
          className="absolute inset-0 z-20 pointer-events-none bg-[#0a0a0a] dark:bg-white transition-opacity duration-300 ease-out flex flex-col items-center justify-center"
          style={{
            opacity: isHovering ? 1 : 0,
            WebkitMaskImage: `radial-gradient(circle 200px at ${mousePosition.x}px ${mousePosition.y}px, black 100%, transparent 100%)`,
            maskImage: `radial-gradient(circle 200px at ${mousePosition.x}px ${mousePosition.y}px, black 100%, transparent 100%)`,
          }}
        >
          {/* Background Pattern */}
          <div className="absolute inset-0 flex flex-col overflow-hidden opacity-[0.04] dark:opacity-[0.06] pointer-events-none select-none" aria-hidden="true">
            {Array.from({ length: 15 }).map((_, i) => (
              <div 
                key={i} 
                className="whitespace-nowrap text-[8vw] font-black leading-[0.85] tracking-tighter text-white dark:text-black uppercase"
                style={{ marginLeft: i % 2 === 0 ? '-5vw' : '0vw' }}
              >
                {Array(20).fill("PLANFLOW ").join("")}
              </div>
            ))}
          </div>
          <div className="relative w-full flex items-center justify-center">
            {content(true)}
          </div>
          
          {/* Dummy buttons to match base layer height for perfect centering */}
          <div className="relative mt-10 flex flex-col sm:flex-row justify-center gap-3 opacity-0 pointer-events-none w-full max-w-[240px] sm:max-w-none sm:w-auto mx-auto" aria-hidden="true">
            <Button size="lg" className="rounded-full px-8 text-base h-12 w-full sm:w-auto">
              <Link href={primaryBtnLink}>{primaryBtnText}</Link>
            </Button>
            <Button size="lg" variant="outline" className="rounded-full px-8 text-base h-12 w-full sm:w-auto">
              <Link href={secondaryBtnLink}>{secondaryBtnText}</Link>
            </Button>
          </div>
        </div>
      )}

      {/* Interactive Buttons Layer (Above mask) */}
      <div className="relative z-30 mt-10 flex flex-col sm:flex-row justify-center gap-3 w-full max-w-[240px] sm:max-w-none sm:w-auto mx-auto">
        <Button size="lg" className="rounded-full px-8 text-base h-12 w-full sm:w-auto transition-all duration-300 hover:scale-105" asChild>
          <Link href={primaryBtnLink}>{primaryBtnText}</Link>
        </Button>
        <Button size="lg" variant="outline" className="rounded-full px-8 text-base h-12 w-full sm:w-auto transition-all duration-300 hover:scale-105 bg-background/50 backdrop-blur-sm hover:bg-accent" asChild>
          <Link href={secondaryBtnLink}>{secondaryBtnText}</Link>
        </Button>
      </div>
    </section>
  );
}
