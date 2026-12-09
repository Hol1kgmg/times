import type { ReactNode } from "react";
import styles from "./post.module.css";

export const Post = ({
  avatar,
  name,
  heading: Heading,
  muted = false,
  className,
  children,
}: {
  avatar: ReactNode;
  name: ReactNode;
  heading: "h2" | "h3";
  muted?: boolean;
  className?: string;
  children: ReactNode;
}) => (
  <article className={className === undefined ? styles.post : `${styles.post} ${className}`}>
    <span aria-hidden className={muted ? `${styles.avatar} ${styles.muted}` : styles.avatar}>
      {avatar}
    </span>
    <Heading className={styles.name}>{name}</Heading>
    <div className={styles.body}>{children}</div>
  </article>
);
