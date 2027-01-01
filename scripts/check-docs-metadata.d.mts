export interface DocsMetadataOptions {
  repositoryRoot?: string;
  siteDir: string;
  highValuePages?: readonly string[];
}

export interface DocsMetadataResult {
  checkedPages: number;
  curatedDescriptions: string[];
}

export const HIGH_VALUE_PAGES: readonly string[];

export function validateDocsMetadata(options: DocsMetadataOptions): Promise<DocsMetadataResult>;

export function parseFrontMatterDescription(source: string): string;
