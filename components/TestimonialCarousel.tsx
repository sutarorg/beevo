"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { IconArrowRight, IconShield } from "@/components/Icons";
import { TESTIMONIALS } from "@/lib/content";

export default function TestimonialCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const active = TESTIMONIALS[activeIndex] ?? TESTIMONIALS[0];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % TESTIMONIALS.length);
    }, 2000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="testi-stage">
      <div className="card testi-card">
        <div className="testi-card-top">
          <span className="preview-quote-label"><IconShield /> Seller story</span>
          <span className="testi-progress" aria-live="polite">{String(activeIndex + 1).padStart(2, "0")} / {String(TESTIMONIALS.length).padStart(2, "0")}</span>
        </div>
        <blockquote>&ldquo;{active.quote}&rdquo;</blockquote>
        <div className="testi-who">
          <Image className="testi-avatar-image" src={active.image} alt={`${active.name}, ${active.role} profile portrait`} width={76} height={76} />
          <span><b>{active.name}</b><br /><small>{active.role}</small></span>
        </div>
        <span className="preview-flag"><IconShield /> Preview only — seller story content provided for editorial review</span>
      </div>
      <div className="testi-switcher" role="tablist" aria-label="Choose a seller story">
        {TESTIMONIALS.map((testimonial, index) => (
          <button
            className={index === activeIndex ? "active" : ""}
            key={testimonial.name}
            type="button"
            role="tab"
            aria-selected={index === activeIndex}
            aria-label={`Show ${testimonial.name}'s story`}
            onClick={() => setActiveIndex(index)}
          >
            {testimonial.name.charAt(0)}
          </button>
        ))}
        <span className="testi-switcher-hint"><IconArrowRight /> click a letter</span>
      </div>
    </div>
  );
}
