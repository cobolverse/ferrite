      * TILES: the ground, a tile to a texel, as the page lays it out:
      * how much of each ore is there, and what stands on it (a
      * machine, a belt, a tree), for the dark under things. PREVIEW
      * is the ground a machine you are about to build would take.
       01 ORE-MAP.
          05 ORE-ROW OCCURS 96 TIMES.
             10 ORE-SPOT OCCURS 96 TIMES.
                15 ORE-M           COMP-1.
                15 ORE-L           COMP-1.
                15 ORE-Q           COMP-1.
                15 ORE-P           COMP-1.
       01 USE-MAP.
          05 USE-ROW OCCURS 96 TIMES.
             10 USE-SPOT OCCURS 96 TIMES.
                15 USE-SOLID       COMP-1.
                15 USE-BELT        COMP-1.
                15 USE-POWER       COMP-1.
                15 USE-SPARE       COMP-1.
       01 PREVIEW.
          05 PREVIEW-X0            COMP-1.
          05 PREVIEW-Z0            COMP-1.
          05 PREVIEW-X1            COMP-1.
          05 PREVIEW-Z1            COMP-1.
          05 PREVIEW-OK            COMP-1.
          05 GRID-SHOW             COMP-1.
          05 HOVER-X               COMP-1.
          05 HOVER-Z               COMP-1.
