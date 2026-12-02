// A sync strip on a cheap phone stays coloured and about two lines tall.
// Tablet and laptop keep the larger strip through md: classes on the caller.
// Form errors do not use these classes. They stay large enough to read.

export const syncStripCompact = {
  radius: "rounded-xl",
  pad: "px-3 py-2",
  icon: "size-[18px]",
  message: "text-sm font-medium leading-snug",
  secondary: "text-xs leading-snug",
  button: "h-9 px-3 text-sm",
} as const;
