/**
 * Shared Mantine theme (Requirement 10.1), modeled on NBA.com.
 *
 * A single {@link createTheme} applied once at the root via `MantineProvider`
 * so every management and public view renders with the same visual language:
 *   - NBA navy (#1D428A) as the primary color and NBA red (#C8102E) for
 *     destructive actions and accents,
 *   - black header bars over a light gray page with white cards,
 *   - condensed, bold, uppercase-friendly headings (Roboto Condensed) over a
 *     Roboto body, with small, nearly square corners.
 *
 * The app defaults to the light color scheme, like NBA.com; a header toggle
 * still lets a visitor switch to dark. Components should not re-theme locally.
 */
import { createTheme, rem } from '@mantine/core';

const BODY_FONT =
  '"Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';
const HEADING_FONT =
  '"Roboto Condensed", "Arial Narrow", "Roboto", "Segoe UI", Helvetica, Arial, sans-serif';

export const theme = createTheme({
  primaryColor: 'nba-blue',
  // Shade 6 is the exact brand navy; dark mode uses a lighter step for contrast.
  primaryShade: { light: 6, dark: 4 },
  defaultRadius: 'sm',
  black: '#000000',
  fontFamily: BODY_FONT,
  headings: {
    fontFamily: HEADING_FONT,
    fontWeight: '700',
    sizes: {
      h1: { fontSize: rem(40), lineHeight: '1.05' },
      h2: { fontSize: rem(30), lineHeight: '1.1' },
      h3: { fontSize: rem(20), lineHeight: '1.2' },
    },
  },
  colors: {
    // NBA navy ramp; index 6 = #1D428A (brand blue).
    'nba-blue': [
      '#e8eef8',
      '#cdd9ee',
      '#9bb3dc',
      '#6789c9',
      '#3f67b6',
      '#2a54a3',
      '#1d428a',
      '#17387a',
      '#112d66',
      '#0b2250',
    ],
    // NBA red ramp; index 6 = #C8102E (brand red).
    'nba-red': [
      '#fde8eb',
      '#f9ccd3',
      '#f199a7',
      '#e8667b',
      '#de3c56',
      '#d52342',
      '#c8102e',
      '#b00c27',
      '#960821',
      '#7c051a',
    ],
  },
  components: {
    Table: {
      defaultProps: {
        striped: true,
        highlightOnHover: true,
        verticalSpacing: 'sm',
        horizontalSpacing: 'md',
      },
    },
    Button: {
      defaultProps: {
        radius: 'sm',
      },
      styles: {
        root: { fontWeight: 700, letterSpacing: rem(0.3) },
      },
    },
    Card: {
      defaultProps: {
        radius: 'sm',
      },
    },
    Badge: {
      defaultProps: {
        radius: 'xs',
      },
    },
  },
});
