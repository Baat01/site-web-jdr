import { ComicTheme } from '../../themes/ComicTheme';
import { CustomAssetTheme } from '../../themes/CustomAssetTheme';
import { GrimoireTheme } from '../../themes/GrimoireTheme';
import { ScrollTheme } from '../../themes/ScrollTheme';
import { SlicedAssetTheme } from '../../themes/SlicedAssetTheme';
import { SystemTheme } from '../../themes/SystemTheme';
import { getThemeDefinition } from '../../themes/registry';
import type { CharacterSheet } from '../../types';

export interface ThemeRendererProps {
  sheet: CharacterSheet;
  viewIndex?: number;
  singlePageIndex?: number;
  mobileFluid?: boolean;
}

export function ThemeRenderer({
  sheet,
  viewIndex = 0,
  singlePageIndex,
  mobileFluid = false,
}: ThemeRendererProps) {
  const themeDef = getThemeDefinition(sheet);

  switch (themeDef.kind) {
    case 'procedural-grimoire':
      return (
        <GrimoireTheme
          sheet={sheet}
          spreadIndex={viewIndex}
          singlePageIndex={singlePageIndex}
          mobileFluid={mobileFluid}
        />
      );
    case 'procedural-scroll':
      return (
        <ScrollTheme
          sheet={sheet}
          pageIndex={singlePageIndex ?? viewIndex}
          mobileFluid={mobileFluid}
        />
      );
    case 'procedural-system':
      return (
        <SystemTheme
          sheet={sheet}
          pageIndex={singlePageIndex ?? viewIndex}
          mobileFluid={mobileFluid}
        />
      );
    case 'procedural-comic':
      return (
        <ComicTheme
          sheet={sheet}
          spreadIndex={viewIndex}
          singlePageIndex={singlePageIndex}
          mobileFluid={mobileFluid}
        />
      );
    case 'asset-sliced':
      if (themeDef.slices) {
        return (
          <SlicedAssetTheme
            sheet={sheet}
            slices={themeDef.slices}
            cardVariant={themeDef.cardVariant}
            spreadIndex={viewIndex}
            pageIndex={singlePageIndex ?? viewIndex}
            singlePageIndex={singlePageIndex}
            mobileFluid={mobileFluid}
          />
        );
      }
      return (
        <GrimoireTheme
          sheet={sheet}
          spreadIndex={viewIndex}
          singlePageIndex={singlePageIndex}
          mobileFluid={mobileFluid}
        />
      );
    case 'asset-custom':
      return (
        <CustomAssetTheme
          sheet={sheet}
          pageIndex={singlePageIndex ?? viewIndex}
          mobileFluid={mobileFluid}
        />
      );
  }
}
