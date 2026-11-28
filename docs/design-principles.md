# Design principles

These principles apply to every PWF interface and every theme. They are not a
description of the `metro` theme.

## The guiding question

On every page, can people see **where they are, what they can do here, and where
they can go next**, from the heading, the navigation, and the content?

One question leads to different surfaces:

| Surface | What answers it first |
| --- | --- |
| Application shell | breadcrumb, active page, contextual links |
| Space Stage | the entry points to the sections |
| Media player | what is playing, its state, the main control |
| Settings | group labels, help texts, the state of each choice |

## Principles

The five principles below are PWF's reading of the Metro design language as the
Windows Phone design team described it in 2011 (Mike Kruzeniski,
[From Transportation to Pixels](https://blogs.windows.com/windowsdeveloper/2011/02/17/from-transportation-to-pixels/)).
The post names transit and airline graphic design among its visual inspirations.
The rules in the second column are PWF's own.

| Principle | What it means in PWF |
| --- | --- |
| Reduce | Cut what does not help the task. Focus indicators, error messages, and clear labels are not decoration and stay. |
| Typography carries information | Titles, section titles, status, and secondary data differ by size, weight, and spacing, and the visual order matches the HTML heading order. |
| Content before chrome | Frames and effects must not compete with content. A highlighted surface marks a relevant destination or state. |
| Motion explains | A transition may show that a layer opened or a state changed. State and destination stay clear without movement. |
| Be honest to the medium | Design for the screen and the input in use. Themes may imitate materials as a style, never as the only carrier of meaning. |

## Form factors

A side bar, a mobile page selector, and a narrow document view may look
different. What has to stay is that location, destinations, and ways to operate
are understandable with mouse, touch, and keyboard. A horizontal gesture or a
clipped heading alone never carries navigation.

## Acceptance checks

Run these for a change to shell, themes, or motion, in `standard` and in at least
one expressive theme such as `metro`.

**Orientation.** Along start → components → documentation, page title,
breadcrumb, and active navigation entry name the same place. Desktop links and
the mobile selector lead to the same destinations. Keyboard focus stays visible.
Opening a page by its address and going back work like ordinary page navigation.

**Type.** At 320 CSS pixels, and separately at 200 % zoom, headings and the main
action stay readable and reachable. Check long German texts, light and dark. The
heading order makes sense without styles.

**Motion.** Focus, state, and operability are the same with normal and reduced
motion. A flow that waits for an animation also ends when the animation is
canceled or never runs. Try repeating the action quickly.

**State.** Loading, empty, and error states are labeled and can be told apart
without color. Product data stays in the integration that supplies it.

**Media.** Kind of media, state, and main action are clear without artwork and
with a long title; native playback stays available.

## Background

David V. Kimball's documentary about the Metro design language
([video](https://www.youtube.com/watch?v=MYyyhAhHgT8)) prompted this review. Its
scenes and transcript were not evaluated for this document, so nothing here is a
claim about what the film says.
