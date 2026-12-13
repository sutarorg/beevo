"use client";
import Link from "next/link";
import { useState } from "react";
import { NAV } from "@/lib/site";
import { BrandMark, IconMenu, IconX, IconArrowRight } from "@/components/Icons";

export default function Header() {
  const [open, setOpen] = useState(false);
  return (
    <header className="header">
      <div className="wrap header-in">
        <Link className="brand" href="/" aria-label="BEEVO home">
          <BrandMark /> BEEVO
        </Link>
        <nav className="nav" aria-label="Primary">
          {NAV.map((n) => <Link key={n.href} href={n.href}>{n.label}</Link>)}
        </nav>
        <div className="header-cta">
          <Link className="btn btn-ghost btn-sm" href="/login/">Login</Link>
          <Link className="btn btn-lime btn-sm" href="/signup/">Create your store <IconArrowRight /></Link>
          <button className="burger" aria-expanded={open} aria-label="Toggle menu" onClick={() => setOpen(!open)}>{open ? <IconX /> : <IconMenu />}</button>
        </div>
      </div>
      <nav className={`mobile-nav ${open ? "open" : ""}`} aria-label="Mobile">
        {NAV.map((n) => <Link key={n.href} href={n.href} onClick={() => setOpen(false)}>{n.label}</Link>)}
        <Link href="/login/" onClick={() => setOpen(false)}>Login</Link>
        <Link href="/signup/" onClick={() => setOpen(false)}>Create your store</Link>
      </nav>
    </header>
  );
}
