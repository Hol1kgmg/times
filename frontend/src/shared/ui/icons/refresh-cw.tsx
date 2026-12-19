import { motion } from "motion/react";
import type { Variants } from "motion/react";

import { getVariants, useAnimateIconContext, IconWrapper } from "@animate-ui/react/icons";
import type { IconProps } from "@animate-ui/react/icons";

type RefreshCwProps = IconProps<keyof typeof animations>;

// 形が半回転で重なるので、押すたびに付け直して 0 から回しても止まった形が変わらない
const animations = {
  default: {
    group: {
      initial: { rotate: 0 },
      animate: { rotate: 180, transition: { duration: 0.3, ease: "easeOut" } },
    },
  } satisfies Record<string, Variants>,
  reverse: {
    group: {
      initial: { rotate: 0 },
      animate: { rotate: -180, transition: { duration: 0.3, ease: "easeOut" } },
    },
  } satisfies Record<string, Variants>,
} as const;

const IconComponent = ({ size, ...props }: RefreshCwProps) => {
  const { controls } = useAnimateIconContext();
  const variants = getVariants(animations);

  return (
    <motion.svg
      fill="none"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      viewBox="0 0 24 24"
      width={size}
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <motion.g animate={controls} initial="initial" variants={variants.group}>
        <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
        <path d="M21 3v5h-5" />
        <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
        <path d="M8 16H3v5" />
      </motion.g>
    </motion.svg>
  );
};

const RefreshCw = (props: RefreshCwProps) => <IconWrapper icon={IconComponent} {...props} />;

export {
  animations,
  RefreshCw,
  RefreshCw as RefreshCwIcon,
  type RefreshCwProps,
  type RefreshCwProps as RefreshCwIconProps,
};
