export const wideWordmark = String.raw`
  ██████   ██████  ███    █  ████████  ██████   ██████  ██      ██  ████████
 ██       ██      ████   █     ██    ██    ██ ██    ██ ██      ██     ██
 ██  ████ ██      ██ ██  █     ██    ██    ██ ██    ██ ██      ██     ██
 ██    ██ ██      ██  ██ █     ██    ██    ██ ██    ██ ██      ██     ██
  ██████   ██████ ██   ███     ██     ██████   ██████  ███████ ██     ██
`;

export const compactWordmark = String.raw`
 ▗▄▄▖  ▗▄▄▖▘▗▖  ▗▖
▐▌ ▐▌▐▌    ▐▛▚▖▐▌
▐▛▀▚▖▐▌    ▐▌ ▝▜▌
▐▌ ▐▌▝▚▄▄▖ ▐▌  ▐▌
`;

export const tinyWordmark = String.raw`
gcn
toolkit
`;

export const heroIcon = String.raw`
      ▗▄▄▄▄▖
   ▗▄▄▀▘  ▝▀▄▄▖
 ▗▄▀   ▗▄▄▖   ▀▄▖
▐▌   ▗█▀  ▀█▖   ▐▌
▐▌   ▐▌ ██ ▐▌   ▐▌
▐▌   ▝█▄▄▄▄█▘   ▐▌
 ▝▄▖   ▝▀▀▘   ▗▄▀
   ▝▄▄▖    ▗▄▄▀
      ▝▀▀▀▀▘
`;

export const compactIcon = String.raw`
   ▗▄▄▖
 ▗█▀▀▀█▖
 ▐█ ██ █▌
 ▝█▄▄▄█▘
   ▝▀▘
`;

export const tinyIcon = String.raw`
▗▄▖
▐▛▌
▝▀▘
`;

export function getAsciiArtWidth(value: string): number {
  return value
    .trim()
    .split("\n")
    .reduce((max, line) => Math.max(max, line.length), 0);
}

export function selectWordmark(terminalWidth: number): string {
  const wideWidth = getAsciiArtWidth(wideWordmark);
  const compactWidth = getAsciiArtWidth(compactWordmark);

  if (terminalWidth >= wideWidth + 2) {
    return wideWordmark.trimEnd();
  }

  if (terminalWidth >= compactWidth + 2) {
    return compactWordmark.trimEnd();
  }

  return tinyWordmark.trimEnd();
}

export function selectIcon(terminalWidth: number): string {
  const heroWidth = getAsciiArtWidth(heroIcon);
  const compactWidth = getAsciiArtWidth(compactIcon);

  if (terminalWidth >= heroWidth + 2) {
    return heroIcon.trimEnd();
  }

  if (terminalWidth >= compactWidth + 2) {
    return compactIcon.trimEnd();
  }

  return tinyIcon.trimEnd();
}
