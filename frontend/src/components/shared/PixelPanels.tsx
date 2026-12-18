import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function PixelIntro({
  title,
  description,
  image,
}: {
  title: string;
  description: string;
  image: string;
}) {
  return (
    <header className="pixel-intro">
      <div className="pixel-intro-copy">
        <h1 className="portal-page-title">{title}</h1>
        <p>{description}</p>
      </div>
      <figure className="pixel-intro-art">
        <img src={image} width="700" height="467" alt="" decoding="async" />
      </figure>
    </header>
  );
}

export function PixelBar({
  children,
  icon: Icon,
}: {
  children: ReactNode;
  icon: LucideIcon;
}) {
  return (
    <div className="pixel-bar">
      <div className="pixel-bar-label">{children}</div>
      <span className="pixel-bar-icon">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
    </div>
  );
}
