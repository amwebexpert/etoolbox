interface Rgb {
  r: number;
  g: number;
  b: number;
}

const hexToRgb = (hex: string): Rgb => {
  const n = parseInt(hex.replace("#", ""), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};

const rgbToHex = ({ r, g, b }: Rgb): string =>
  `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

interface BlendArgs {
  hex1: string;
  hex2: string;
  t: number;
}

const blend = ({ hex1, hex2, t }: BlendArgs): string => {
  const a = hexToRgb(hex1);
  const b = hexToRgb(hex2);
  return rgbToHex({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t });
};

interface ShadeArgs {
  hex: string;
  amount: number;
}

const lighten = ({ hex, amount }: ShadeArgs): string => blend({ hex1: hex, hex2: "#ffffff", t: amount });
const darken = ({ hex, amount }: ShadeArgs): string => blend({ hex1: hex, hex2: "#000000", t: amount });

interface LogoColors {
  shade1: string;
  shade2: string;
  shade3: string;
  shade4: string;
  shade5: string;
  shade6: string;
}

interface DeriveLogoColorsArgs {
  primary: string;
  secondary: string;
}

export const deriveLogoColors = ({ primary, secondary }: DeriveLogoColorsArgs): LogoColors => ({
  shade1: darken({ hex: primary, amount: 0.1 }),
  shade2: primary,
  shade3: primary,
  shade4: blend({ hex1: primary, hex2: secondary, t: 0.5 }),
  shade5: secondary,
  shade6: lighten({ hex: secondary, amount: 0.08 }),
});
