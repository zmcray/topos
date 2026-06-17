# Design System - Topos

## Product Context
- **What this is:** Topos is a local-first desktop workbench for turning markdown thesis artifacts into structured, reviewable arguments.
- **Who it's for:** Operators, writers, and builders who work through deep thesis development in local folders.
- **Space/industry:** Local-first writing tools, knowledge workbenches, research organizers, and operating-system-like productivity surfaces.
- **Project type:** Tauri desktop app with dense workspace navigation, selected-paper reading, scan diagnostics, and resume context.

## Aesthetic Direction
- **Direction:** Dark scholarly command surface.
- **Decoration level:** Restrained. Use a subtle dotted field and quiet depth, not decorative cards or illustration.
- **Mood:** Calm, serious, and structured. The product should feel like a place where raw thoughts become robust arguments.
- **Reference sites:** https://obsidian.md/, https://www.literatureandlatte.com/scrivener/overview, https://ulysses.app/, https://capacities.io/, https://anytype.io/, https://linear.app/, https://tana.inc/

## Typography
- **Display/Hero:** Newsreader - for selected thesis mastheads and argument-level moments. It gives academic authority without feeling playful.
- **Body:** IBM Plex Sans - for UI, controls, lists, and support text. It is sober, compact, and works well in dark dense software.
- **UI/Labels:** IBM Plex Sans, 500-600 weight only. Avoid oversized bold labels.
- **Data/Tables:** IBM Plex Mono - for file paths, scan metadata, counts, and exact state labels.
- **Code:** IBM Plex Mono.
- **Loading:** Prefer self-hosted fonts for the desktop app. Google Fonts is acceptable only for prototypes.
- **Scale:** UI 12/13/15/17px; body 15px; selected thesis masthead 42-68px depending on viewport; reader heading 26-38px.

## Color
- **Approach:** Dark-first, restrained, warm. Avoid blue status markers.
- **Background:** `#191917`
- **Rail:** `#252523`
- **Panel:** `#222220`
- **Raised panel:** `#2A2A28`
- **Field:** `#1C1C1A`
- **Line:** `#373733`
- **Soft line:** `#2D2D2A`
- **Text:** `#EFEEE8`
- **Soft text:** `#C9C5BA`
- **Muted text:** `#918D83`
- **Faint text:** `#67645D`
- **Primary accent:** amber `#D87948` - active work, locked/reopened state, primary emphasis.
- **Secondary accent:** moss `#85856D` - quiet secondary information.
- **Semantic:** success `#75AA8C`, warning `#D0A036`, error `#C86F60`.
- **Dark mode:** Primary mode. If a light mode is added later, redesign it separately; do not simply invert this palette.

## Spacing
- **Base unit:** 4px.
- **Density:** Compact, but not cramped. Lists and rails should scan quickly; selected-paper content gets more air.
- **Scale:** 2xs(2) xs(4) sm(8) md(16) lg(24) xl(32) 2xl(48) 3xl(64).

## Layout
- **Approach:** Selected-thesis focus with a muted workspace rail.
- **Left rail:** Shows workspace identity, scan health, stage filter, and thesis index. Thesis rows use subtle pill-box containers so each paper is a distinct selectable unit.
- **Main surface:** Starts from the selected paper, not from a generic prompt. Use a thesis masthead, current artifact console, and active argument work list.
- **Portfolio overview:** Separate mode. Do not show the full pipeline board above a selected paper.
- **Grid:** Desktop app shell uses a fixed rail around 292px and a centered content column around 760-1060px.
- **Border radius:** sm 6px, md 10px, lg 18px. Use larger radii only for command surfaces and thesis pill boxes, not every element.

## Motion
- **Approach:** Minimal-functional.
- **Easing:** enter ease-out, exit ease-in, move ease-in-out.
- **Duration:** micro 80ms, short 140-180ms, medium 220-280ms.
- **Use:** Selection, hover, panel reveal, and scan state changes. No decorative choreography.

## Stage State Language
- **Locked:** Closed amber lock. The stage is a stable dependency that later stages must preserve.
- **Reopened:** Open amber lock. Later work invalidated the stage, so the user must return and re-lock it before moving forward.
- **Active:** Filled amber circle, same size as the open ring.
- **Open/not started:** Amber ring.
- **Rule:** Do not use generic checkmarks for argument completion. Topos is tracking argument discipline, not task completion.

## Product Design Rules
- The selected-paper view should be quieter than the portfolio overview.
- Scan metadata should be visible but not presented as a large card.
- Avoid blue as a status color. Amber is the primary attention color.
- Avoid playful typography, oversized bold UI labels, chunky white cards, and generic productivity-app sidebars.
- Prefer compact lists, restrained pill boxes, subtle borders, and typography-led hierarchy.

## Decisions Log
| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-06-17 | Initial design system locked | Based on /design-consultation and user feedback. Current approved direction is a dark scholarly command surface with selected-thesis focus, Topos-native rail, amber state language, and lock/reopen semantics. |
