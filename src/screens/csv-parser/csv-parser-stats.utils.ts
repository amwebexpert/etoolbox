export const getDelimiterDisplay = (delimiter: string): string => {
  if (delimiter === "\t") return "Tab";
  if (delimiter === " ") return "Space";
  return delimiter;
};
