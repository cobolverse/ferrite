       IDENTIFICATION DIVISION.
       PROGRAM-ID. LAND.
      *----------------------------------------------------------------
      * Paints the basin, one CALL for each pixel of the ground: dry
      * grass and dust from smooth noise, the ore where the map says
      * it lies (blended between tiles, with ragged edges), the dark
      * that gathers round whatever stands on it, the shadows from the
      * SUN picture, the grid you build on, and the ground a machine
      * you are about to build would take: green if it can go there,
      * red if not.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it plays.
       01 GRASS-R                  COMP-1 VALUE 0.36.
       01 GRASS-G                  COMP-1 VALUE 0.34.
       01 GRASS-B                  COMP-1 VALUE 0.17.
       01 MEADOW                   COMP-1 VALUE 0.5.
          88 MEADOW-RANGE          VALUE 0 THRU 1.
       01 ORE-EDGE                 COMP-1 VALUE 0.3.
          88 ORE-EDGE-RANGE        VALUE 0 THRU 1.
       01 GRID-LINES               COMP-1 VALUE 1.
          88 GRID-LINES-RANGE      VALUE 0 THRU 2.
       01 SHADOW-BIAS              COMP-1 VALUE 0.0016.
       01 HAZE-REACH               COMP-1 VALUE 0.0022.
          88 HAZE-REACH-RANGE      VALUE 0 THRU 0.03.
       01 EXPOSURE                 COMP-1 VALUE 1.0.
       LOCAL-STORAGE SECTION.
       COPY SHADING.
       COPY SHADOWWS.
       COPY NOISEWS.
       01 TX                       COMP-1.
       01 TZ                       COMP-1.
       01 GX                       COMP-1.
       01 GZ                       COMP-1.
       01 FX                       COMP-1.
       01 FZ                       COMP-1.
       01 COL-NO                   PIC S9(9) COMP-5.
       01 ROW-NO                   PIC S9(9) COMP-5.
       01 C2                       PIC S9(9) COMP-5.
       01 R2                       PIC S9(9) COMP-5.
       01 W-M                      COMP-1.
       01 W-L                      COMP-1.
       01 W-Q                      COMP-1.
       01 W-P                      COMP-1.
       01 SOLID                    COMP-1.
       01 BELTED                   COMP-1.
       01 RAGGED                   COMP-1.
       01 FINE                     COMP-1.
       01 BROAD                    COMP-1.
       01 LUCK                     COMP-1.
       01 AMOUNT                   COMP-1.
       01 LINE-AT                  COMP-1.
       01 INSIDE                   PIC 9 COMP-5.
       01 FAR-AWAY                 COMP-1.
       01 HAZE                     COMP-1.
       01 MARK                     COMP-1.
       LINKAGE SECTION.
       COPY SURFACE.
       COPY LIGHTS.
       COPY AIR.
       COPY SUNLIGHT.
       COPY SUNPIC.
       COPY TILES.
       01 FRAME.
          05 SCREEN-W              COMP-1.
          05 SCREEN-H              COMP-1.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING SPOT FACING COLOR-OUT.
       MAIN-LINE.
           MOVE 0 TO SN-X SN-Z
           MOVE 1 TO SN-Y
           MOVE 0 TO GLOW-R GLOW-G GLOW-B
           MOVE 1 TO OCCLUSION
           COMPUTE TX = SPOT-X + 48
           COMPUTE TZ = SPOT-Z + 48
           MOVE 0 TO INSIDE
           IF TX >= 0 AND TX < 96 AND TZ >= 0 AND TZ < 96
               MOVE 1 TO INSIDE
           END-IF
           PERFORM GROW-THE-GRASS
           IF INSIDE = 1
               PERFORM READ-THE-MAP
               PERFORM LAY-THE-ORE
               PERFORM DARK-UNDER-THINGS
               PERFORM DRAW-THE-GRID
               PERFORM SHOW-THE-PREVIEW
           ELSE
               PERFORM OUTSIDE-THE-WORKS
           END-IF
           PERFORM FIND-THE-SHADOW
           PERFORM LIGHT-THE-SURFACE
           PERFORM INTO-THE-HAZE
           MOVE SHADE-R TO OUT-R
           MOVE SHADE-G TO OUT-G
           MOVE SHADE-B TO OUT-B
           GOBACK.

      * Dry grass, greener in the hollows, and bare dust in patches.
       GROW-THE-GRASS.
           MOVE 0 TO NOISE-SEED
           COMPUTE NOISE-X = TX * 0.06
           MOVE 0.5 TO NOISE-Y
           COMPUTE NOISE-Z = TZ * 0.06
           PERFORM NOISE-AT
           MOVE NOISE TO BROAD
           COMPUTE NOISE-X = TX * 0.9
           MOVE 3.5 TO NOISE-Y
           COMPUTE NOISE-Z = TZ * 0.9
           PERFORM NOISE-AT
           MOVE NOISE TO FINE
           COMPUTE LUCK = FUNCTION SIN(TX * 127.1 + TZ * 311.7)
                        * 43758.5453
           COMPUTE LUCK = LUCK - FUNCTION INTEGER(LUCK)
           IF LUCK < 0
               ADD 1 TO LUCK
           END-IF
           COMPUTE AMOUNT = FUNCTION MAX(0, FUNCTION MIN(1,
                            (BROAD - 0.35) * 2.5)) * MEADOW
           COMPUTE ALBEDO-R = GRASS-R + (0.16 - GRASS-R) * AMOUNT
           COMPUTE ALBEDO-G = GRASS-G + (0.27 - GRASS-G) * AMOUNT
           COMPUTE ALBEDO-B = GRASS-B + (0.1 - GRASS-B) * AMOUNT
           COMPUTE AMOUNT = 0.8 + FINE * 0.3 + LUCK * 0.12
           COMPUTE ALBEDO-R = ALBEDO-R * AMOUNT
           COMPUTE ALBEDO-G = ALBEDO-G * AMOUNT
           COMPUTE ALBEDO-B = ALBEDO-B * AMOUNT
           IF BROAD < 0.3
               COMPUTE AMOUNT = FUNCTION MIN(1, (0.3 - BROAD) * 6)
               COMPUTE ALBEDO-R = ALBEDO-R + (0.4 - ALBEDO-R) * AMOUNT
               COMPUTE ALBEDO-G = ALBEDO-G + (0.33 - ALBEDO-G)
                                * AMOUNT
               COMPUTE ALBEDO-B = ALBEDO-B + (0.24 - ALBEDO-B)
                                * AMOUNT
           END-IF
           MOVE 0 TO METALNESS
           COMPUTE ROUGHNESS = 0.92 - LUCK * 0.05
           COMPUTE OCCLUSION = 0.85 + FINE * 0.15.

      * The four tiles round this pixel, blended: how much of each ore,
      * and how much is built on.
       READ-THE-MAP.
           COMPUTE GX = TX - 0.5
           COMPUTE GZ = TZ - 0.5
           COMPUTE COL-NO = FUNCTION INTEGER(GX)
           COMPUTE ROW-NO = FUNCTION INTEGER(GZ)
           COMPUTE FX = GX - COL-NO
           COMPUTE FZ = GZ - ROW-NO
           COMPUTE C2 = FUNCTION MIN(COL-NO + 2, 96)
           COMPUTE R2 = FUNCTION MIN(ROW-NO + 2, 96)
           COMPUTE COL-NO = FUNCTION MAX(COL-NO + 1, 1)
           COMPUTE ROW-NO = FUNCTION MAX(ROW-NO + 1, 1)
           COMPUTE W-M = (ORE-M(ROW-NO, COL-NO) * (1 - FX)
                        + ORE-M(ROW-NO, C2) * FX) * (1 - FZ)
                       + (ORE-M(R2, COL-NO) * (1 - FX)
                        + ORE-M(R2, C2) * FX) * FZ
           COMPUTE W-L = (ORE-L(ROW-NO, COL-NO) * (1 - FX)
                        + ORE-L(ROW-NO, C2) * FX) * (1 - FZ)
                       + (ORE-L(R2, COL-NO) * (1 - FX)
                        + ORE-L(R2, C2) * FX) * FZ
           COMPUTE W-Q = (ORE-Q(ROW-NO, COL-NO) * (1 - FX)
                        + ORE-Q(ROW-NO, C2) * FX) * (1 - FZ)
                       + (ORE-Q(R2, COL-NO) * (1 - FX)
                        + ORE-Q(R2, C2) * FX) * FZ
           COMPUTE W-P = (ORE-P(ROW-NO, COL-NO) * (1 - FX)
                        + ORE-P(ROW-NO, C2) * FX) * (1 - FZ)
                       + (ORE-P(R2, COL-NO) * (1 - FX)
                        + ORE-P(R2, C2) * FX) * FZ
           COMPUTE SOLID = (USE-SOLID(ROW-NO, COL-NO) * (1 - FX)
                        + USE-SOLID(ROW-NO, C2) * FX) * (1 - FZ)
                       + (USE-SOLID(R2, COL-NO) * (1 - FX)
                        + USE-SOLID(R2, C2) * FX) * FZ
           COMPUTE BELTED = (USE-BELT(ROW-NO, COL-NO) * (1 - FX)
                        + USE-BELT(ROW-NO, C2) * FX) * (1 - FZ)
                       + (USE-BELT(R2, COL-NO) * (1 - FX)
                        + USE-BELT(R2, C2) * FX) * FZ.

      * Ore: where the blend passes a half, give or take the noise.
       LAY-THE-ORE.
           COMPUTE RAGGED = (FINE - 0.5) * ORE-EDGE
           COMPUTE AMOUNT = FUNCTION MAX(0, FUNCTION MIN(1,
                            (W-M + RAGGED - 0.42) * 7))
           IF AMOUNT > 0
               COMPUTE ALBEDO-R = ALBEDO-R + (0.075 + LUCK * 0.04
                                - ALBEDO-R) * AMOUNT
               COMPUTE ALBEDO-G = ALBEDO-G + (0.075 + LUCK * 0.04
                                - ALBEDO-G) * AMOUNT
               COMPUTE ALBEDO-B = ALBEDO-B + (0.085 + LUCK * 0.045
                                - ALBEDO-B) * AMOUNT
               IF LUCK > 0.9
                   COMPUTE METALNESS = AMOUNT * 0.8
                   COMPUTE ROUGHNESS = 0.9 - AMOUNT * 0.6
               END-IF
           END-IF
           COMPUTE AMOUNT = FUNCTION MAX(0, FUNCTION MIN(1,
                            (W-L + RAGGED - 0.42) * 7))
           IF AMOUNT > 0
               COMPUTE MARK = 0.8 + 0.2 * FUNCTION SIN(TX * 5 + TZ * 3
                            + FINE * 6)
               COMPUTE ALBEDO-R = ALBEDO-R + (0.07 * MARK - ALBEDO-R)
                                * AMOUNT
               COMPUTE ALBEDO-G = ALBEDO-G + (0.3 * MARK + LUCK * 0.05
                                - ALBEDO-G) * AMOUNT
               COMPUTE ALBEDO-B = ALBEDO-B + (0.2 * MARK - ALBEDO-B)
                                * AMOUNT
           END-IF
           COMPUTE AMOUNT = FUNCTION MAX(0, FUNCTION MIN(1,
                            (W-Q + RAGGED - 0.42) * 7))
           IF AMOUNT > 0
               COMPUTE ALBEDO-R = ALBEDO-R + (0.62 + LUCK * 0.12
                                - ALBEDO-R) * AMOUNT
               COMPUTE ALBEDO-G = ALBEDO-G + (0.61 + LUCK * 0.12
                                - ALBEDO-G) * AMOUNT
               COMPUTE ALBEDO-B = ALBEDO-B + (0.6 + LUCK * 0.14
                                - ALBEDO-B) * AMOUNT
               IF LUCK > 0.93
                   COMPUTE GLOW-R = AMOUNT * 0.05
                   COMPUTE GLOW-G = AMOUNT * 0.05
                   COMPUTE GLOW-B = AMOUNT * 0.06
                   COMPUTE ROUGHNESS = 0.9 - AMOUNT * 0.75
               END-IF
           END-IF
           COMPUTE AMOUNT = FUNCTION MAX(0, FUNCTION MIN(1,
                            (W-P + RAGGED - 0.42) * 7))
           IF AMOUNT > 0
               COMPUTE ALBEDO-R = ALBEDO-R + (0.1 + FINE * 0.04
                                - ALBEDO-R) * AMOUNT
               COMPUTE ALBEDO-G = ALBEDO-G + (0.065 + FINE * 0.02
                                - ALBEDO-G) * AMOUNT
               COMPUTE ALBEDO-B = ALBEDO-B + (0.04 - ALBEDO-B)
                                * AMOUNT
               COMPUTE ROUGHNESS = ROUGHNESS - AMOUNT * (0.35
                                 + FINE * 0.25)
           END-IF.

      * The sky can't get under a machine, and only a little under a
      * belt: the ground round them is darker.
       DARK-UNDER-THINGS.
           COMPUTE OCCLUSION = OCCLUSION * (1 - FUNCTION MIN(1, SOLID)
                             * 0.55 - FUNCTION MIN(1, BELTED) * 0.2).

       DRAW-THE-GRID.
           IF GRID-SHOW <= 0
               EXIT PARAGRAPH
           END-IF
           COMPUTE FX = TX - FUNCTION INTEGER(TX)
           COMPUTE FZ = TZ - FUNCTION INTEGER(TZ)
           COMPUTE LINE-AT = FUNCTION MIN(FUNCTION MIN(FX, 1 - FX),
                             FUNCTION MIN(FZ, 1 - FZ))
           IF LINE-AT < 0.03
               COMPUTE AMOUNT = (1 - LINE-AT / 0.03) * GRID-SHOW
                              * GRID-LINES * 0.22
               COMPUTE ALBEDO-R = ALBEDO-R * (1 - AMOUNT)
               COMPUTE ALBEDO-G = ALBEDO-G * (1 - AMOUNT)
               COMPUTE ALBEDO-B = ALBEDO-B * (1 - AMOUNT)
           END-IF
           IF FUNCTION INTEGER(TX) = HOVER-X
              AND FUNCTION INTEGER(TZ) = HOVER-Z AND LINE-AT < 0.06
               COMPUTE GLOW-R = GLOW-R + 0.25
               COMPUTE GLOW-G = GLOW-G + 0.25
               COMPUTE GLOW-B = GLOW-B + 0.22
           END-IF.

       SHOW-THE-PREVIEW.
           IF PREVIEW-OK < -0.5
               EXIT PARAGRAPH
           END-IF
           IF TX >= PREVIEW-X0 AND TX < PREVIEW-X1
              AND TZ >= PREVIEW-Z0 AND TZ < PREVIEW-Z1
               COMPUTE LINE-AT = FUNCTION MIN(FUNCTION MIN(
                       TX - PREVIEW-X0, PREVIEW-X1 - TX),
                       FUNCTION MIN(TZ - PREVIEW-Z0, PREVIEW-Z1 - TZ))
               COMPUTE AMOUNT = 0.12 + 0.5 * FUNCTION MAX(0,
                                1 - LINE-AT / 0.08)
               IF PREVIEW-OK > 0.5
                   COMPUTE GLOW-R = GLOW-R + 0.1 * AMOUNT
                   COMPUTE GLOW-G = GLOW-G + 0.5 * AMOUNT
                   COMPUTE GLOW-B = GLOW-B + 0.3 * AMOUNT
               ELSE
                   COMPUTE GLOW-R = GLOW-R + 0.6 * AMOUNT
                   COMPUTE GLOW-G = GLOW-G + 0.08 * AMOUNT
                   COMPUTE GLOW-B = GLOW-B + 0.05 * AMOUNT
               END-IF
           END-IF.

      * Past the edge of the works the grass grows taller and darker,
      * and a line of white pegs marks where the works end.
       OUTSIDE-THE-WORKS.
           COMPUTE ALBEDO-R = ALBEDO-R * 0.82
           COMPUTE ALBEDO-G = ALBEDO-G * 0.88
           COMPUTE ALBEDO-B = ALBEDO-B * 0.8
           COMPUTE LINE-AT = FUNCTION MAX(FUNCTION MAX(0 - TX,
                             TX - 96), FUNCTION MAX(0 - TZ, TZ - 96))
           IF LINE-AT < 0.12
               COMPUTE FX = (TX + TZ) * 0.5
               COMPUTE FX = FX - FUNCTION INTEGER(FX)
               IF FX < 0.5
                   MOVE 0.75 TO ALBEDO-R ALBEDO-G
                   MOVE 0.7 TO ALBEDO-B
               END-IF
           END-IF.

       INTO-THE-HAZE.
           COMPUTE FAR-AWAY = FUNCTION SQRT((EYE-X - SPOT-X) ** 2
                            + (EYE-Y - SPOT-Y) ** 2
                            + (EYE-Z - SPOT-Z) ** 2)
           COMPUTE HAZE = 1 - FUNCTION EXP(0 - FAR-AWAY * HAZE-REACH)
           COMPUTE SHADE-R = SHADE-R + (HAZE-R - SHADE-R) * HAZE
           COMPUTE SHADE-G = SHADE-G + (HAZE-G - SHADE-G) * HAZE
           COMPUTE SHADE-B = SHADE-B + (HAZE-B - SHADE-B) * HAZE.

       TAKE-THIS-LIGHT.
           MOVE LIGHT-COLOR(LIGHT-NO) TO THIS-COLOR
           IF LIGHT-NO = 1
               COMPUTE LC-R = LC-R * SUN-LIT
               COMPUTE LC-G = LC-G * SUN-LIT
               COMPUTE LC-B = LC-B * SUN-LIT
           END-IF.

       COPY NOISE.
       COPY SHADOW.
       COPY LIGHTING REPLACING ==PERFORM DEVELOP-THE-FILM== BY
                               ==CONTINUE==
                               ==MOVE LIGHT-COLOR(LIGHT-NO) TO
                               THIS-COLOR== BY
                               ==PERFORM TAKE-THIS-LIGHT==.
