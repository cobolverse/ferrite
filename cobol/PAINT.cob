       IDENTIFICATION DIVISION.
       PROGRAM-ID. PAINT.
      *----------------------------------------------------------------
      * Paints every machine, belt, tree and thing on a belt: one CALL
      * for each pixel. The paint number from the model says what the
      * surface is made of, the actor's TINT is its colour, and cob3d's
      * LIGHTING lights it, physically, by the sun and the sky. The sun
      * is held back where the SUN picture says something stands in
      * its way: the shadows. The film is left to FINISH, after the
      * glow, so a lamp or a kiln's mouth can be far brighter than
      * white.
      *
      * The ridges of a belt, the courses of a kiln's bricks, the lamps
      * of a panel and the grid of a core plane are worked out from
      * where the pixel is on its shape.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it plays.
       01 EXPOSURE                 COMP-1 VALUE 1.0.
          88 EXPOSURE-RANGE        VALUE 0.2 THRU 4.
       01 LAMP-POWER               COMP-1 VALUE 2.2.
          88 LAMP-POWER-RANGE      VALUE 0 THRU 12.
       01 FIRE-POWER               COMP-1 VALUE 2.6.
          88 FIRE-POWER-RANGE      VALUE 0 THRU 12.
       01 EDGE-SHINE               COMP-1 VALUE 0.5.
          88 EDGE-SHINE-RANGE      VALUE 0 THRU 2.
       01 RIM-LIGHT                COMP-1 VALUE 0.35.
          88 RIM-LIGHT-RANGE       VALUE 0 THRU 2.
       01 BELT-RIDGES              COMP-1 VALUE 6.
          88 BELT-RIDGES-RANGE     VALUE 1 THRU 20.
       01 SHADOW-BIAS              COMP-1 VALUE 0.0016.
       01 HAZE-REACH               COMP-1 VALUE 0.0022.
          88 HAZE-REACH-RANGE      VALUE 0 THRU 0.03.
      * What each paint is made of.
       01 STEEL-R                  COMP-1 VALUE 0.07.
       01 STEEL-G                  COMP-1 VALUE 0.075.
       01 STEEL-B                  COMP-1 VALUE 0.085.
       01 CREAM-R                  COMP-1 VALUE 0.80.
       01 CREAM-G                  COMP-1 VALUE 0.74.
       01 CREAM-B                  COMP-1 VALUE 0.60.
       LOCAL-STORAGE SECTION.
       COPY SHADING.
       COPY SHADOWWS.
       01 PAINT-NO                 PIC S9(4) COMP-5.
       01 NEAREST-EDGE             COMP-1.
       01 LINE-ACROSS              COMP-1.
       01 CELL                     COMP-1.
       01 CELL-X                   COMP-1.
       01 CELL-Y                   COMP-1.
       01 LUCK                     COMP-1.
       01 FAR-AWAY                 COMP-1.
       01 RIM                      COMP-1.
       01 PULSE                    COMP-1.
       01 LIT-UP                   COMP-1.
       01 TO-EYE-X                 COMP-1.
       01 TO-EYE-Y                 COMP-1.
       01 TO-EYE-Z                 COMP-1.
       01 BX                       COMP-1.
       01 BZ                       COMP-1.
       01 RADIUS                   COMP-1.
       01 ALONG                    COMP-1.
       01 HAZE                     COMP-1.
       01 HARD                     PIC 9 COMP-5.
       LINKAGE SECTION.
       COPY SURFACE.
       COPY HANDED.
       COPY LIGHTS.
       COPY AIR.
       COPY SUNLIGHT.
       COPY SUNPIC.
       01 FRAME.
          05 SCREEN-W              COMP-1.
          05 SCREEN-H              COMP-1.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING SPOT FACING KIT TINT ON-SHAPE
                                SHAPE-FACING CORNERS-OFF COLOR-OUT.
       MAIN-LINE.
           COMPUTE MAG = FUNCTION SQRT(FACING-X ** 2 + FACING-Y ** 2
                                      + FACING-Z ** 2) + 0.000001
           COMPUTE SN-X = FACING-X / MAG
           COMPUTE SN-Y = FACING-Y / MAG
           COMPUTE SN-Z = FACING-Z / MAG
           COMPUTE PAINT-NO = KIT-PAINT + 0.5
           MOVE 0 TO GLOW-R GLOW-G GLOW-B
           MOVE 1 TO HARD
           COMPUTE OCCLUSION = KIT-SHADE * (0.75 + 0.25 * SN-Y)
      *    Down by the ground, a little darker: what the sky can't
      *    reach under a machine.
           COMPUTE OCCLUSION = OCCLUSION * (0.55 + 0.45
                             * FUNCTION MIN(1, SPOT-Y * 2.5 + 0.2))
           COMPUTE PULSE = 0.8 + 0.2 * FUNCTION SIN(CLOCK * 4
                         + TINT-OWN * 7)
           COMPUTE LIT-UP = LAMP-POWER * (0.35 + KIT-GLOW)
           COMPUTE LUCK = FUNCTION SIN(ON-X * 12.9898 + ON-Y * 78.233
                        + ON-Z * 37.719) * 43758.5453
           COMPUTE LUCK = LUCK - FUNCTION INTEGER(LUCK)
           IF LUCK < 0
               ADD 1 TO LUCK
           END-IF
           EVALUATE PAINT-NO
               WHEN 1 PERFORM ENAMEL
               WHEN 2 PERFORM DARK-STEEL
               WHEN 3 PERFORM GLASS
               WHEN 4 PERFORM A-LAMP
               WHEN 5 PERFORM BARE-STEEL
               WHEN 6 PERFORM FIRE
               WHEN 7 PERFORM RED-LAMP
               WHEN 8 PERFORM CREAM
               WHEN 9 PERFORM ROCK
               WHEN 10 PERFORM BELT-ALONG
               WHEN 11 PERFORM BELT-BEND
               WHEN 12 PERFORM BELT-BEND
               WHEN 13 PERFORM COPPER
               WHEN 14 PERFORM BRICK
               WHEN 15 PERFORM BARK
               WHEN 16 PERFORM NEEDLES
               WHEN 17 PERFORM LAMP-PANEL
               WHEN 18 PERFORM FERRITE
               WHEN 19 PERFORM CORE-GRID
               WHEN 20 PERFORM BOARD
               WHEN 21 PERFORM TAPE
               WHEN 22 PERFORM CRYSTAL
               WHEN 23 PERFORM BOG
               WHEN 24 PERFORM CONCRETE
               WHEN 25 PERFORM BELT-ACROSS
               WHEN OTHER PERFORM CREAM
           END-EVALUATE
           IF HARD = 1
               PERFORM CATCH-THE-EDGES
           END-IF
      *    Chosen, or a ghost of what you are about to build: lit up.
           COMPUTE GLOW-R = GLOW-R + KIT-FLASH * (0.25 + TINT-R * 0.2)
           COMPUTE GLOW-G = GLOW-G + KIT-FLASH * (0.3 + TINT-G * 0.2)
           COMPUTE GLOW-B = GLOW-B + KIT-FLASH * (0.35 + TINT-B * 0.2)
           PERFORM FIND-THE-SHADOW
           PERFORM LIGHT-THE-SURFACE
           PERFORM LIGHT-THE-RIM
           PERFORM INTO-THE-HAZE
           MOVE SHADE-R TO OUT-R
           MOVE SHADE-G TO OUT-G
           MOVE SHADE-B TO OUT-B
           GOBACK.

      * Enamel in the actor's colour, a little worn near the ground.
       ENAMEL.
           COMPUTE CELL = 0.82 + 0.18 * FUNCTION MIN(1, ON-Y * 3)
           COMPUTE ALBEDO-R = TINT-R * 0.8 * CELL
           COMPUTE ALBEDO-G = TINT-G * 0.8 * CELL
           COMPUTE ALBEDO-B = TINT-B * 0.8 * CELL
           MOVE 0.1 TO METALNESS
           COMPUTE ROUGHNESS = 0.34 + LUCK * 0.08.

       DARK-STEEL.
           MOVE STEEL-R TO ALBEDO-R
           MOVE STEEL-G TO ALBEDO-G
           MOVE STEEL-B TO ALBEDO-B
           MOVE 0.8 TO METALNESS
           COMPUTE ROUGHNESS = 0.42 + LUCK * 0.1.

      * Nearly black and very smooth. A valve glows from its heart;
      * a window glows from inside, more at night.
       GLASS.
           MOVE 0.02 TO ALBEDO-R
           MOVE 0.026 TO ALBEDO-G
           MOVE 0.03 TO ALBEDO-B
           MOVE 0 TO METALNESS
           MOVE 0.05 TO ROUGHNESS
           COMPUTE RADIUS = ON-X * ON-X + ON-Z * ON-Z
           COMPUTE GLOW-R = 0.9 * (0.15 + NIGHT * 0.6) * KIT-GLOW
                  + TINT-OWN * 1.6 * FUNCTION EXP(0 - RADIUS * 300)
           COMPUTE GLOW-G = 0.62 * (0.15 + NIGHT * 0.6) * KIT-GLOW
                  + TINT-OWN * 0.5 * FUNCTION EXP(0 - RADIUS * 300)
           COMPUTE GLOW-B = 0.36 * (0.15 + NIGHT * 0.6) * KIT-GLOW
                  + TINT-OWN * 0.12 * FUNCTION EXP(0 - RADIUS * 300).

       A-LAMP.
           COMPUTE ALBEDO-R = TINT-R * 0.3
           COMPUTE ALBEDO-G = TINT-G * 0.3
           COMPUTE ALBEDO-B = TINT-B * 0.3
           MOVE 0 TO METALNESS
           MOVE 0.3 TO ROUGHNESS
           MOVE 0 TO HARD
           COMPUTE GLOW-R = (0.4 + TINT-R) * LIT-UP * PULSE
           COMPUTE GLOW-G = (0.3 + TINT-G) * LIT-UP * PULSE
           COMPUTE GLOW-B = (0.2 + TINT-B) * LIT-UP * PULSE.

       BARE-STEEL.
           MOVE 0.6 TO ALBEDO-R
           MOVE 0.62 TO ALBEDO-G
           MOVE 0.66 TO ALBEDO-B
           MOVE 1 TO METALNESS
           COMPUTE ROUGHNESS = 0.28 + LUCK * 0.1.

      * A kiln's mouth or a dynamo's fire: dull when cold, white-hot
      * and flickering when it works.
       FIRE.
           MOVE 0.08 TO ALBEDO-R
           MOVE 0.04 TO ALBEDO-G
           MOVE 0.03 TO ALBEDO-B
           MOVE 0 TO METALNESS
           MOVE 0.8 TO ROUGHNESS
           MOVE 0 TO HARD
           COMPUTE CELL = 0.75 + 0.25 * FUNCTION SIN(CLOCK * 17
                        + ON-X * 9) * FUNCTION SIN(CLOCK * 11 + 2)
           COMPUTE CELL = CELL * FIRE-POWER * (0.08 + KIT-GLOW)
           COMPUTE GLOW-R = 1.0 * CELL
           COMPUTE GLOW-G = 0.38 * CELL
           COMPUTE GLOW-B = 0.08 * CELL.

       RED-LAMP.
           MOVE 0.3 TO ALBEDO-R
           MOVE 0.03 TO ALBEDO-G
           MOVE 0.02 TO ALBEDO-B
           MOVE 0 TO METALNESS
           MOVE 0.4 TO ROUGHNESS
           MOVE 0 TO HARD
           COMPUTE CELL = FUNCTION SIN(CLOCK * 3)
           IF CELL < 0
               MOVE 0.1 TO CELL
           END-IF
           COMPUTE GLOW-R = 2.0 * CELL * LAMP-POWER * 0.5
           COMPUTE GLOW-G = 0.15 * CELL * LAMP-POWER * 0.5
           COMPUTE GLOW-B = 0.08 * CELL * LAMP-POWER * 0.5.

       CREAM.
           MOVE CREAM-R TO ALBEDO-R
           MOVE CREAM-G TO ALBEDO-G
           MOVE CREAM-B TO ALBEDO-B
           MOVE 0.04 TO METALNESS
           COMPUTE ROUGHNESS = 0.48 + LUCK * 0.08.

      * Rock: rough, a little of the actor's colour, flecked.
       ROCK.
           COMPUTE CELL = 0.75 + LUCK * 0.5
           COMPUTE ALBEDO-R = TINT-R * CELL
           COMPUTE ALBEDO-G = TINT-G * CELL
           COMPUTE ALBEDO-B = TINT-B * CELL
           MOVE 0.05 TO METALNESS
           MOVE 0.85 TO ROUGHNESS
           IF LUCK > 0.93
               MOVE 0.6 TO METALNESS
               MOVE 0.3 TO ROUGHNESS
           END-IF.

      * Rubber with ridges that run the way the belt goes, between two
      * steel rails.
       BELT-ALONG.
           MOVE ON-Z TO ALONG
           MOVE ON-X TO BX
           PERFORM THE-BELT.
       BELT-ACROSS.
           MOVE ON-X TO ALONG
           MOVE ON-Z TO BX
           PERFORM THE-BELT.
      * A bend runs round a front corner of its tile: along it is how
      * far round, a diamond angle (no arctangent on a GPU's budget).
       BELT-BEND.
           IF PAINT-NO = 11
               COMPUTE BX = 0.5 - ON-X
           ELSE
               COMPUTE BX = ON-X + 0.5
           END-IF
           COMPUTE BZ = 0.5 - ON-Z
           COMPUTE RADIUS = FUNCTION SQRT(BX * BX + BZ * BZ)
           COMPUTE ALONG = BX / (BX + BZ + 0.0001) * 0.785
           COMPUTE BX = RADIUS - 0.5
           PERFORM THE-BELT.
       THE-BELT.
           MOVE 0.055 TO ALBEDO-R
           MOVE 0.055 TO ALBEDO-G
           MOVE 0.06 TO ALBEDO-B
           MOVE 0 TO METALNESS
           MOVE 0.72 TO ROUGHNESS
           MOVE 0 TO HARD
           IF SF-Y > 0.5
               COMPUTE CELL = (ALONG - CLOCK * BELT-RUN) * BELT-RIDGES
               COMPUTE CELL = CELL - FUNCTION INTEGER(CELL)
               IF CELL < 0
                   ADD 1 TO CELL
               END-IF
               IF CELL < 0.22
                   MOVE 0.1 TO ALBEDO-R ALBEDO-G
                   MOVE 0.11 TO ALBEDO-B
                   MOVE 0.55 TO ROUGHNESS
               END-IF
               IF FUNCTION ABS(BX) > 0.37
                   PERFORM BARE-STEEL
               END-IF
           ELSE
               PERFORM DARK-STEEL
           END-IF.

      * Copper, wound: fine bands across it.
       COPPER.
           COMPUTE CELL = 0.85 + 0.15 * FUNCTION SIN(ON-X * 120)
           COMPUTE ALBEDO-R = 0.95 * CELL
           COMPUTE ALBEDO-G = 0.52 * CELL
           COMPUTE ALBEDO-B = 0.3 * CELL
           MOVE 1 TO METALNESS
           MOVE 0.3 TO ROUGHNESS.

      * Brick in courses, each course half a brick on from the last,
      * sooty toward the top.
       BRICK.
           COMPUTE CELL-Y = ON-Y / 0.11
           COMPUTE CELL = CELL-Y - FUNCTION INTEGER(CELL-Y)
           COMPUTE CELL-X = (ON-X + ON-Z) / 0.24
                          + FUNCTION INTEGER(CELL-Y) * 0.5
           COMPUTE CELL-X = CELL-X - FUNCTION INTEGER(CELL-X)
           IF CELL-X < 0
               ADD 1 TO CELL-X
           END-IF
           COMPUTE LUCK = FUNCTION SIN(FUNCTION INTEGER(CELL-Y) * 7.1
                 + FUNCTION INTEGER((ON-X + ON-Z) / 0.24) * 3.7)
           COMPUTE ALBEDO-R = 0.42 + LUCK * 0.06
           COMPUTE ALBEDO-G = 0.16 + LUCK * 0.03
           COMPUTE ALBEDO-B = 0.09
           MOVE 0 TO METALNESS
           MOVE 0.85 TO ROUGHNESS
           IF CELL < 0.12 OR CELL-X < 0.07
               MOVE 0.5 TO ALBEDO-R
               MOVE 0.47 TO ALBEDO-G
               MOVE 0.42 TO ALBEDO-B
               COMPUTE OCCLUSION = OCCLUSION * 0.8
           END-IF
           COMPUTE CELL = FUNCTION MAX(0, ON-Y - 1.0) * 0.6
           COMPUTE ALBEDO-R = ALBEDO-R * (1 - FUNCTION MIN(0.8, CELL))
           COMPUTE ALBEDO-G = ALBEDO-G * (1 - FUNCTION MIN(0.8, CELL))
           COMPUTE ALBEDO-B = ALBEDO-B * (1 - FUNCTION MIN(0.8, CELL)).

       BARK.
           COMPUTE ALBEDO-R = 0.22 + LUCK * 0.05
           COMPUTE ALBEDO-G = 0.15 + LUCK * 0.03
           MOVE 0.1 TO ALBEDO-B
           MOVE 0 TO METALNESS
           MOVE 0.9 TO ROUGHNESS
           MOVE 0 TO HARD.

      * Needles or leaves, in the tree's own green.
       NEEDLES.
           COMPUTE CELL = 0.75 + LUCK * 0.45
           COMPUTE ALBEDO-R = TINT-R * CELL
           COMPUTE ALBEDO-G = TINT-G * CELL
           COMPUTE ALBEDO-B = TINT-B * CELL
           MOVE 0 TO METALNESS
           MOVE 0.8 TO ROUGHNESS
           MOVE 0 TO HARD
           COMPUTE OCCLUSION = OCCLUSION * (0.6 + 0.4 * SN-Y).

      * A panel of lamps, the console of the old machines: each lamp
      * goes on and off as the machine works, faster when it works
      * hard, and all at once when it boots.
       LAMP-PANEL.
           MOVE 0.03 TO ALBEDO-R ALBEDO-G ALBEDO-B
           MOVE 0.3 TO METALNESS
           MOVE 0.4 TO ROUGHNESS
           MOVE 0 TO HARD
           IF FUNCTION ABS(SF-X) > 0.5
               COMPUTE CELL-X = ON-Z * 9
           ELSE
               COMPUTE CELL-X = ON-X * 9
           END-IF
           COMPUTE CELL-Y = ON-Y * 9
           COMPUTE BX = CELL-X - FUNCTION INTEGER(CELL-X) - 0.5
           COMPUTE BZ = CELL-Y - FUNCTION INTEGER(CELL-Y) - 0.5
           COMPUTE LUCK = FUNCTION SIN(FUNCTION INTEGER(CELL-X) * 12.9
                 + FUNCTION INTEGER(CELL-Y) * 78.2
                 + FUNCTION INTEGER(CLOCK * (1 + KIT-GLOW * 5)
                 + TINT-OWN * 13) * 37.7) * 43758.5
           COMPUTE LUCK = LUCK - FUNCTION INTEGER(LUCK)
           IF LUCK < 0
               ADD 1 TO LUCK
           END-IF
           IF BX * BX + BZ * BZ < 0.09
               IF LUCK > 0.55 - KIT-GLOW * 0.2 OR KIT-FLASH > 1
                   COMPUTE CELL = LAMP-POWER * (0.5 + KIT-GLOW)
                   IF LUCK > 0.85
                       COMPUTE GLOW-R = 1.4 * CELL
                       COMPUTE GLOW-G = 0.25 * CELL
                       COMPUTE GLOW-B = 0.1 * CELL
                   ELSE
                       COMPUTE GLOW-R = 1.3 * CELL
                       COMPUTE GLOW-G = 0.75 * CELL
                       COMPUTE GLOW-B = 0.25 * CELL
                   END-IF
               ELSE
                   MOVE 0.08 TO ALBEDO-R
                   MOVE 0.06 TO ALBEDO-G
                   MOVE 0.04 TO ALBEDO-B
               END-IF
           END-IF.

      * Ferrite: black and glossy, with the hole through the bead.
       FERRITE.
           MOVE 0.035 TO ALBEDO-R ALBEDO-G
           MOVE 0.04 TO ALBEDO-B
           MOVE 0.35 TO METALNESS
           MOVE 0.22 TO ROUGHNESS
           IF ON-X * ON-X + ON-Z * ON-Z < 0.0025
               MOVE 0.005 TO ALBEDO-R ALBEDO-G ALBEDO-B
               MOVE 0.9 TO ROUGHNESS
           END-IF.

      * A core plane: copper wires on a dark frame, a bead where every
      * two of them cross.
       CORE-GRID.
           MOVE 0.08 TO ALBEDO-R
           MOVE 0.1 TO ALBEDO-G
           MOVE 0.09 TO ALBEDO-B
           MOVE 0.2 TO METALNESS
           MOVE 0.6 TO ROUGHNESS
           MOVE 0 TO HARD
           COMPUTE CELL-X = ON-X * 18
           COMPUTE CELL-Y = ON-Z * 18
           COMPUTE BX = CELL-X - FUNCTION INTEGER(CELL-X) - 0.5
           COMPUTE BZ = CELL-Y - FUNCTION INTEGER(CELL-Y) - 0.5
           IF FUNCTION ABS(BX) < 0.09 OR FUNCTION ABS(BZ) < 0.09
               MOVE 0.85 TO ALBEDO-R
               MOVE 0.48 TO ALBEDO-G
               MOVE 0.28 TO ALBEDO-B
               MOVE 1 TO METALNESS
               MOVE 0.35 TO ROUGHNESS
           END-IF
           IF BX * BX + BZ * BZ < 0.05
               MOVE 0.03 TO ALBEDO-R ALBEDO-G ALBEDO-B
               MOVE 0.3 TO METALNESS
               MOVE 0.25 TO ROUGHNESS
           END-IF.

       BOARD.
           MOVE 0.05 TO ALBEDO-R
           MOVE 0.24 TO ALBEDO-G
           MOVE 0.12 TO ALBEDO-B
           MOVE 0 TO METALNESS
           MOVE 0.5 TO ROUGHNESS
           MOVE 0 TO HARD
           COMPUTE CELL = ON-X * 40
           COMPUTE CELL = CELL - FUNCTION INTEGER(CELL)
           IF CELL < 0.15 AND FUNCTION ABS(SF-Y) > 0.5
               MOVE 0.75 TO ALBEDO-R
               MOVE 0.55 TO ALBEDO-G
               MOVE 0.25 TO ALBEDO-B
               MOVE 1 TO METALNESS
               MOVE 0.35 TO ROUGHNESS
           END-IF.

      * A reel of tape: the hub dark, the wound tape brown round it.
       TAPE.
           COMPUTE RADIUS = FUNCTION SQRT(ON-X * ON-X + ON-Y * ON-Y
                          + ON-Z * ON-Z)
           MOVE 0.05 TO ALBEDO-R ALBEDO-G ALBEDO-B
           MOVE 0.6 TO METALNESS
           MOVE 0.35 TO ROUGHNESS
           IF RADIUS > 0.08 AND RADIUS < 0.17
               MOVE 0.2 TO ALBEDO-R
               MOVE 0.13 TO ALBEDO-G
               MOVE 0.08 TO ALBEDO-B
               MOVE 0 TO METALNESS
               MOVE 0.3 TO ROUGHNESS
           END-IF.

       CRYSTAL.
           MOVE 0.82 TO ALBEDO-R
           MOVE 0.86 TO ALBEDO-G
           MOVE 0.92 TO ALBEDO-B
           MOVE 0 TO METALNESS
           MOVE 0.07 TO ROUGHNESS
           COMPUTE GLOW-R = 0.03 + LUCK * 0.03
           COMPUTE GLOW-G = 0.04 + LUCK * 0.03
           COMPUTE GLOW-B = 0.06 + LUCK * 0.04.

       BOG.
           COMPUTE ALBEDO-R = 0.13 + LUCK * 0.04
           COMPUTE ALBEDO-G = 0.085 + LUCK * 0.02
           MOVE 0.05 TO ALBEDO-B
           MOVE 0 TO METALNESS
           COMPUTE ROUGHNESS = 0.45 + LUCK * 0.3.

       CONCRETE.
           COMPUTE CELL = 0.9 + LUCK * 0.15
           COMPUTE ALBEDO-R = 0.48 * CELL
           COMPUTE ALBEDO-G = 0.46 * CELL
           COMPUTE ALBEDO-B = 0.43 * CELL
           MOVE 0 TO METALNESS
           MOVE 0.88 TO ROUGHNESS.

      * Near an edge of its face a surface catches more light, as a
      * real edge is never sharp: lighter, and smoother.
       CATCH-THE-EDGES.
           COMPUTE NEAREST-EDGE = FUNCTION MIN(OFF-A,
                                  FUNCTION MIN(OFF-B, OFF-C))
           IF NEAREST-EDGE < 0.05
               COMPUTE LINE-ACROSS = (1 - NEAREST-EDGE / 0.05)
                                   * EDGE-SHINE
               COMPUTE ALBEDO-R = ALBEDO-R * (1 + LINE-ACROSS * 0.5)
               COMPUTE ALBEDO-G = ALBEDO-G * (1 + LINE-ACROSS * 0.5)
               COMPUTE ALBEDO-B = ALBEDO-B * (1 + LINE-ACROSS * 0.5)
               COMPUTE ROUGHNESS = ROUGHNESS
                                 * (1 - LINE-ACROSS * 0.4)
           END-IF.

      * The edge of a thing seen side on, lit in the colour of the sky.
       LIGHT-THE-RIM.
           COMPUTE TO-EYE-X = EYE-X - SPOT-X
           COMPUTE TO-EYE-Y = EYE-Y - SPOT-Y
           COMPUTE TO-EYE-Z = EYE-Z - SPOT-Z
           COMPUTE FAR-AWAY = FUNCTION SQRT(TO-EYE-X ** 2
                            + TO-EYE-Y ** 2 + TO-EYE-Z ** 2) + 0.0001
           COMPUTE RIM = 1 - FUNCTION MAX(0, (SN-X * TO-EYE-X
                       + SN-Y * TO-EYE-Y + SN-Z * TO-EYE-Z)
                       / FAR-AWAY)
           COMPUTE RIM = RIM ** 3 * RIM-LIGHT * OCCLUSION
           COMPUTE SHADE-R = SHADE-R + RIM-R * RIM
           COMPUTE SHADE-G = SHADE-G + RIM-G * RIM
           COMPUTE SHADE-B = SHADE-B + RIM-B * RIM.

      * Far off, the air between: the haze of a dry afternoon.
       INTO-THE-HAZE.
           COMPUTE HAZE = 1 - FUNCTION EXP(0 - FAR-AWAY * HAZE-REACH)
           COMPUTE SHADE-R = SHADE-R + (HAZE-R - SHADE-R) * HAZE
           COMPUTE SHADE-G = SHADE-G + (HAZE-G - SHADE-G) * HAZE
           COMPUTE SHADE-B = SHADE-B + (HAZE-B - SHADE-B) * HAZE.

      * The sun, the first light, reaches as much as SHADOW says.
       TAKE-THIS-LIGHT.
           MOVE LIGHT-COLOR(LIGHT-NO) TO THIS-COLOR
           IF LIGHT-NO = 1
               COMPUTE LC-R = LC-R * SUN-LIT
               COMPUTE LC-G = LC-G * SUN-LIT
               COMPUTE LC-B = LC-B * SUN-LIT
           END-IF.

       COPY SHADOW.
       COPY LIGHTING REPLACING ==PERFORM DEVELOP-THE-FILM== BY
                               ==CONTINUE==
                               ==MOVE LIGHT-COLOR(LIGHT-NO) TO
                               THIS-COLOR== BY
                               ==PERFORM TAKE-THIS-LIGHT==.
