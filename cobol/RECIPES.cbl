       IDENTIFICATION DIVISION.
       PROGRAM-ID. RECIPES.
      *----------------------------------------------------------------
      * The book of the works: what every machine makes and from what,
      * how long it takes, what each study costs and what it opens up,
      * what every machine costs to build and how much power it draws,
      * and what the Machine Room holds on the first morning.
      *
      * The page CALLs it once when the works open, and again whenever
      * you change it. Change a number and the works follow it: make
      * a core plane need fewer beads, or IPL cost one module.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it plays.
       01 PRICES                   COMP-1 VALUE 1.
          88 PRICES-RANGE          VALUE 0.25 THRU 4.
       01 STUDY-PRICES             COMP-1 VALUE 1.
          88 STUDY-PRICES-RANGE    VALUE 0.1 THRU 4.
       01 PACE                     COMP-1 VALUE 1.
          88 PACE-RANGE            VALUE 0.25 THRU 4.
       COPY THINGS.
      * One recipe at a time, before ADD-THE-RECIPE files it.
       01 NEXT-RECIPE.
          05 R-MACHINE             PIC S9(4) COMP-5.
          05 R-SECONDS             COMP-1.
          05 R-OUT                 PIC S9(4) COMP-5.
          05 R-OUT-COUNT           PIC S9(4) COMP-5.
          05 R-IN-1                PIC S9(4) COMP-5.
          05 R-IN-1-COUNT          PIC S9(4) COMP-5.
          05 R-IN-2                PIC S9(4) COMP-5.
          05 R-IN-2-COUNT          PIC S9(4) COMP-5.
          05 R-IN-3                PIC S9(4) COMP-5.
          05 R-IN-3-COUNT          PIC S9(4) COMP-5.
          05 R-STUDY               PIC S9(4) COMP-5.
       01 NEXT-STUDY.
          05 S-AFTER               PIC S9(4) COMP-5.
          05 S-ITEM-1              PIC S9(4) COMP-5.
          05 S-COST-1              PIC S9(5) COMP-5.
          05 S-ITEM-2              PIC S9(4) COMP-5.
          05 S-COST-2              PIC S9(5) COMP-5.
          05 S-ITEM-3              PIC S9(4) COMP-5.
          05 S-COST-3              PIC S9(5) COMP-5.
          05 S-GIVES-1             PIC S9(4) COMP-5.
          05 S-GIVES-2             PIC S9(4) COMP-5.
          05 S-BETTER              PIC S9(4) COMP-5.
          05 S-BY                  COMP-1.
       01 THIS-MACHINE             PIC S9(4) COMP-5.
       01 ITEM-NO                  PIC S9(4) COMP-5.
       LINKAGE SECTION.
       COPY BOOK.
       PROCEDURE DIVISION USING BOOK.
       OPEN-THE-BOOK.
           MOVE 0 TO RECIPE-COUNT STUDY-COUNT
           PERFORM WRITE-THE-RECIPES
           PERFORM WRITE-THE-STUDIES
           PERFORM WRITE-THE-PRICES
           PERFORM STOCK-THE-ROOM
           GOBACK.

      *----------------------------------------------------------------
      * RECIPES. A bore gives the ore under it; a kiln fires one thing
      * into another; a loom weaves up to three into one. A recipe
      * with a study waits until that study is done.
      *----------------------------------------------------------------
       WRITE-THE-RECIPES.
      *    1 to 4: what a bore brings up, by the ore it stands on.
           MOVE BORE TO R-MACHINE
           MOVE 2.0 TO R-SECONDS
           MOVE MAGNETITE TO R-OUT
           PERFORM ADD-THE-RECIPE
           MOVE BORE TO R-MACHINE
           MOVE 2.0 TO R-SECONDS
           MOVE MALACHITE TO R-OUT
           PERFORM ADD-THE-RECIPE
           MOVE BORE TO R-MACHINE
           MOVE 2.4 TO R-SECONDS
           MOVE QUARTZ TO R-OUT
           PERFORM ADD-THE-RECIPE
           MOVE BORE TO R-MACHINE
           MOVE 1.6 TO R-SECONDS
           MOVE PEAT TO R-OUT
           PERFORM ADD-THE-RECIPE
      *    5: magnetite, fired, is a ferrite bead: the core of a core.
           MOVE KILN TO R-MACHINE
           MOVE 1.6 TO R-SECONDS
           MOVE BEAD TO R-OUT
           MOVE MAGNETITE TO R-IN-1
           MOVE 1 TO R-IN-1-COUNT
           PERFORM ADD-THE-RECIPE
      *    6: malachite, fired and drawn, is two lengths of wire.
           MOVE KILN TO R-MACHINE
           MOVE 1.6 TO R-SECONDS
           MOVE WIRE TO R-OUT
           MOVE 2 TO R-OUT-COUNT
           MOVE MALACHITE TO R-IN-1
           MOVE 1 TO R-IN-1-COUNT
           PERFORM ADD-THE-RECIPE
      *    7: two quartz make one glass.
           MOVE KILN TO R-MACHINE
           MOVE 2.4 TO R-SECONDS
           MOVE GLASS TO R-OUT
           MOVE QUARTZ TO R-IN-1
           MOVE 2 TO R-IN-1-COUNT
           MOVE 2 TO R-STUDY
           PERFORM ADD-THE-RECIPE
      *    8: a core plane, beads threaded on a grid of wires.
           MOVE LOOM TO R-MACHINE
           MOVE 4.0 TO R-SECONDS
           MOVE CORE-PLANE TO R-OUT
           MOVE BEAD TO R-IN-1
           MOVE 6 TO R-IN-1-COUNT
           MOVE WIRE TO R-IN-2
           MOVE 3 TO R-IN-2-COUNT
           MOVE 1 TO R-STUDY
           PERFORM ADD-THE-RECIPE
      *    9: a valve: glass, and wire for its filament.
           MOVE LOOM TO R-MACHINE
           MOVE 3.0 TO R-SECONDS
           MOVE VALVE TO R-OUT
           MOVE GLASS TO R-IN-1
           MOVE 1 TO R-IN-1-COUNT
           MOVE WIRE TO R-IN-2
           MOVE 2 TO R-IN-2-COUNT
           MOVE 2 TO R-STUDY
           PERFORM ADD-THE-RECIPE
      *    10: a gate board: valves that decide, a plane that keeps.
           MOVE LOOM TO R-MACHINE
           MOVE 6.0 TO R-SECONDS
           MOVE GATE-BOARD TO R-OUT
           MOVE VALVE TO R-IN-1
           MOVE 2 TO R-IN-1-COUNT
           MOVE CORE-PLANE TO R-IN-2
           MOVE 1 TO R-IN-2-COUNT
           MOVE WIRE TO R-IN-3
           MOVE 2 TO R-IN-3-COUNT
           MOVE 6 TO R-STUDY
           PERFORM ADD-THE-RECIPE
      *    11: a frame module, a drawer of the mainframe.
           MOVE LOOM TO R-MACHINE
           MOVE 10.0 TO R-SECONDS
           MOVE FRAME-MODULE TO R-OUT
           MOVE GATE-BOARD TO R-IN-1
           MOVE 2 TO R-IN-1-COUNT
           MOVE CORE-PLANE TO R-IN-2
           MOVE 2 TO R-IN-2-COUNT
           MOVE GLASS TO R-IN-3
           MOVE 2 TO R-IN-3-COUNT
           MOVE 8 TO R-STUDY
           PERFORM ADD-THE-RECIPE
      *    12: a dynamo burns a peat for this long.
           MOVE DYNAMO TO R-MACHINE
           MOVE 8.0 TO R-SECONDS
           MOVE PEAT TO R-IN-1
           MOVE 1 TO R-IN-1-COUNT
           MOVE 3 TO R-STUDY
           PERFORM ADD-THE-RECIPE.

       ADD-THE-RECIPE.
           ADD 1 TO RECIPE-COUNT
           MOVE R-MACHINE TO RECIPE-MACHINE(RECIPE-COUNT)
           COMPUTE RECIPE-SECONDS(RECIPE-COUNT) = R-SECONDS / PACE
           MOVE R-OUT TO RECIPE-OUT(RECIPE-COUNT)
           IF R-OUT > 0 AND R-OUT-COUNT < 1
               MOVE 1 TO R-OUT-COUNT
           END-IF
           MOVE R-OUT-COUNT TO RECIPE-OUT-COUNT(RECIPE-COUNT)
           MOVE R-IN-1 TO RECIPE-IN-1(RECIPE-COUNT)
           MOVE R-IN-1-COUNT TO RECIPE-IN-1-COUNT(RECIPE-COUNT)
           MOVE R-IN-2 TO RECIPE-IN-2(RECIPE-COUNT)
           MOVE R-IN-2-COUNT TO RECIPE-IN-2-COUNT(RECIPE-COUNT)
           MOVE R-IN-3 TO RECIPE-IN-3(RECIPE-COUNT)
           MOVE R-IN-3-COUNT TO RECIPE-IN-3-COUNT(RECIPE-COUNT)
           MOVE R-STUDY TO RECIPE-STUDY(RECIPE-COUNT)
           MOVE 0 TO R-MACHINE R-OUT R-OUT-COUNT R-IN-1 R-IN-1-COUNT
                     R-IN-2 R-IN-2-COUNT R-IN-3 R-IN-3-COUNT R-STUDY
           MOVE 0 TO R-SECONDS.

      *----------------------------------------------------------------
      * STUDIES, paid for out of the Machine Room. Each comes after
      * the one in S-AFTER, opens up to two machines, and can make one
      * kind of machine better by S-BY. The last one boots the
      * mainframe, and that is the end of the shift.
      *----------------------------------------------------------------
       WRITE-THE-STUDIES.
      *    1 Weaving: the loom, and the reader to feed it.
           MOVE BEAD TO S-ITEM-1
           MOVE 120 TO S-COST-1
           MOVE WIRE TO S-ITEM-2
           MOVE 80 TO S-COST-2
           MOVE LOOM TO S-GIVES-1
           MOVE READER TO S-GIVES-2
           PERFORM ADD-THE-STUDY
      *    2 Glassware: quartz into glass, glass into valves.
           MOVE 1 TO S-AFTER
           MOVE CORE-PLANE TO S-ITEM-1
           MOVE 8 TO S-COST-1
           MOVE WIRE TO S-ITEM-2
           MOVE 20 TO S-COST-2
           PERFORM ADD-THE-STUDY
      *    3 Steam: the dynamo, which burns peat.
           MOVE 1 TO S-AFTER
           MOVE CORE-PLANE TO S-ITEM-1
           MOVE 10 TO S-COST-1
           MOVE BEAD TO S-ITEM-2
           MOVE 50 TO S-COST-2
           MOVE DYNAMO TO S-GIVES-1
           PERFORM ADD-THE-STUDY
      *    4 Forks: a belt that deals what it carries three ways.
           MOVE 1 TO S-AFTER
           MOVE BEAD TO S-ITEM-1
           MOVE 60 TO S-COST-1
           MOVE WIRE TO S-ITEM-2
           MOVE 40 TO S-COST-2
           MOVE FORK TO S-GIVES-1
           PERFORM ADD-THE-STUDY
      *    5 Quick belts.
           MOVE 2 TO S-AFTER
           MOVE VALVE TO S-ITEM-1
           MOVE 20 TO S-COST-1
           MOVE CORE-PLANE TO S-ITEM-2
           MOVE 10 TO S-COST-2
           MOVE BETTER-BELTS TO S-BETTER
           MOVE 1.6 TO S-BY
           PERFORM ADD-THE-STUDY
      *    6 Gates: the gate board.
           MOVE 2 TO S-AFTER
           MOVE VALVE TO S-ITEM-1
           MOVE 24 TO S-COST-1
           MOVE CORE-PLANE TO S-ITEM-2
           MOVE 16 TO S-COST-2
           PERFORM ADD-THE-STUDY
      *    7 Hot kilns.
           MOVE 3 TO S-AFTER
           MOVE GLASS TO S-ITEM-1
           MOVE 30 TO S-COST-1
           MOVE CORE-PLANE TO S-ITEM-2
           MOVE 16 TO S-COST-2
           MOVE BETTER-KILNS TO S-BETTER
           MOVE 1.5 TO S-BY
           PERFORM ADD-THE-STUDY
      *    8 Frames: the frame module.
           MOVE 6 TO S-AFTER
           MOVE GATE-BOARD TO S-ITEM-1
           MOVE 12 TO S-COST-1
           MOVE CORE-PLANE TO S-ITEM-2
           MOVE 20 TO S-COST-2
           PERFORM ADD-THE-STUDY
      *    9 Deep bores.
           MOVE 6 TO S-AFTER
           MOVE GATE-BOARD TO S-ITEM-1
           MOVE 8 TO S-COST-1
           MOVE VALVE TO S-ITEM-2
           MOVE 20 TO S-COST-2
           MOVE BETTER-BORES TO S-BETTER
           MOVE 1.6 TO S-BY
           PERFORM ADD-THE-STUDY
      *    10 Tight weave.
           MOVE 8 TO S-AFTER
           MOVE FRAME-MODULE TO S-ITEM-1
           MOVE 3 TO S-COST-1
           MOVE GATE-BOARD TO S-ITEM-2
           MOVE 8 TO S-COST-2
           MOVE BETTER-LOOMS TO S-BETTER
           MOVE 1.5 TO S-BY
           PERFORM ADD-THE-STUDY
      *    11 Wide vanes.
           MOVE 3 TO S-AFTER
           MOVE VALVE TO S-ITEM-1
           MOVE 12 TO S-COST-1
           MOVE GLASS TO S-ITEM-2
           MOVE 12 TO S-COST-2
           MOVE BETTER-VANES TO S-BETTER
           MOVE 1.75 TO S-BY
           PERFORM ADD-THE-STUDY
      *    12 IPL: load the first program into the mainframe.
           MOVE 8 TO S-AFTER
           MOVE FRAME-MODULE TO S-ITEM-1
           MOVE 20 TO S-COST-1
           MOVE GATE-BOARD TO S-ITEM-2
           MOVE 10 TO S-COST-2
           MOVE CORE-PLANE TO S-ITEM-3
           MOVE 20 TO S-COST-3
           MOVE BOOT-THE-MAINFRAME TO S-BETTER
           PERFORM ADD-THE-STUDY.

       ADD-THE-STUDY.
           ADD 1 TO STUDY-COUNT
           MOVE S-AFTER TO STUDY-AFTER(STUDY-COUNT)
           MOVE S-ITEM-1 TO STUDY-ITEM-1(STUDY-COUNT)
           MOVE S-ITEM-2 TO STUDY-ITEM-2(STUDY-COUNT)
           MOVE S-ITEM-3 TO STUDY-ITEM-3(STUDY-COUNT)
           COMPUTE STUDY-COST-1(STUDY-COUNT) = FUNCTION MAX(1,
                   FUNCTION INTEGER(S-COST-1 * STUDY-PRICES + 0.5))
           COMPUTE STUDY-COST-2(STUDY-COUNT) = FUNCTION MAX(1,
                   FUNCTION INTEGER(S-COST-2 * STUDY-PRICES + 0.5))
           COMPUTE STUDY-COST-3(STUDY-COUNT) = FUNCTION MAX(1,
                   FUNCTION INTEGER(S-COST-3 * STUDY-PRICES + 0.5))
           IF S-ITEM-2 = 0
               MOVE 0 TO STUDY-COST-2(STUDY-COUNT)
           END-IF
           IF S-ITEM-3 = 0
               MOVE 0 TO STUDY-COST-3(STUDY-COUNT)
           END-IF
           MOVE S-GIVES-1 TO STUDY-GIVES-1(STUDY-COUNT)
           MOVE S-GIVES-2 TO STUDY-GIVES-2(STUDY-COUNT)
           MOVE S-BETTER TO STUDY-BETTER(STUDY-COUNT)
           MOVE S-BY TO STUDY-BY(STUDY-COUNT)
           MOVE 0 TO S-AFTER S-ITEM-1 S-COST-1 S-ITEM-2 S-COST-2
                     S-ITEM-3 S-COST-3 S-GIVES-1 S-GIVES-2 S-BETTER
           MOVE 1 TO S-BY.

      *----------------------------------------------------------------
      * PRICES: what each machine costs from the Machine Room, and the
      * power it draws while it works (less than 0: power it makes).
      * A machine with a study can't be built before that study.
      *----------------------------------------------------------------
       WRITE-THE-PRICES.
           MOVE BELT TO THIS-MACHINE
           MOVE BEAD TO PRICE-ITEM-1(THIS-MACHINE)
           MOVE 1 TO PRICE-COST-1(THIS-MACHINE)
           MOVE 0 TO PRICE-POWER(THIS-MACHINE)
           MOVE BORE TO THIS-MACHINE
           MOVE BEAD TO PRICE-ITEM-1(THIS-MACHINE)
           MOVE 8 TO PRICE-COST-1(THIS-MACHINE)
           MOVE WIRE TO PRICE-ITEM-2(THIS-MACHINE)
           MOVE 4 TO PRICE-COST-2(THIS-MACHINE)
           MOVE 1.0 TO PRICE-POWER(THIS-MACHINE)
           MOVE KILN TO THIS-MACHINE
           MOVE BEAD TO PRICE-ITEM-1(THIS-MACHINE)
           MOVE 10 TO PRICE-COST-1(THIS-MACHINE)
           MOVE 1.5 TO PRICE-POWER(THIS-MACHINE)
           MOVE LOOM TO THIS-MACHINE
           MOVE BEAD TO PRICE-ITEM-1(THIS-MACHINE)
           MOVE 20 TO PRICE-COST-1(THIS-MACHINE)
           MOVE WIRE TO PRICE-ITEM-2(THIS-MACHINE)
           MOVE 16 TO PRICE-COST-2(THIS-MACHINE)
           MOVE 2.5 TO PRICE-POWER(THIS-MACHINE)
           MOVE 1 TO PRICE-STUDY(THIS-MACHINE)
           MOVE VANE TO THIS-MACHINE
           MOVE BEAD TO PRICE-ITEM-1(THIS-MACHINE)
           MOVE 4 TO PRICE-COST-1(THIS-MACHINE)
           MOVE WIRE TO PRICE-ITEM-2(THIS-MACHINE)
           MOVE 6 TO PRICE-COST-2(THIS-MACHINE)
           MOVE -2.0 TO PRICE-POWER(THIS-MACHINE)
           MOVE DYNAMO TO THIS-MACHINE
           MOVE BEAD TO PRICE-ITEM-1(THIS-MACHINE)
           MOVE 30 TO PRICE-COST-1(THIS-MACHINE)
           MOVE CORE-PLANE TO PRICE-ITEM-2(THIS-MACHINE)
           MOVE 6 TO PRICE-COST-2(THIS-MACHINE)
           MOVE -12.0 TO PRICE-POWER(THIS-MACHINE)
           MOVE 3 TO PRICE-STUDY(THIS-MACHINE)
           MOVE READER TO THIS-MACHINE
           MOVE BEAD TO PRICE-ITEM-1(THIS-MACHINE)
           MOVE 6 TO PRICE-COST-1(THIS-MACHINE)
           MOVE WIRE TO PRICE-ITEM-2(THIS-MACHINE)
           MOVE 6 TO PRICE-COST-2(THIS-MACHINE)
           MOVE 0.3 TO PRICE-POWER(THIS-MACHINE)
           MOVE 1 TO PRICE-STUDY(THIS-MACHINE)
           MOVE FORK TO THIS-MACHINE
           MOVE BEAD TO PRICE-ITEM-1(THIS-MACHINE)
           MOVE 3 TO PRICE-COST-1(THIS-MACHINE)
           MOVE WIRE TO PRICE-ITEM-2(THIS-MACHINE)
           MOVE 2 TO PRICE-COST-2(THIS-MACHINE)
           MOVE 4 TO PRICE-STUDY(THIS-MACHINE)
           MOVE BRIDGE TO THIS-MACHINE
           MOVE BEAD TO PRICE-ITEM-1(THIS-MACHINE)
           MOVE 4 TO PRICE-COST-1(THIS-MACHINE)
           MOVE WIRE TO PRICE-ITEM-2(THIS-MACHINE)
           MOVE 2 TO PRICE-COST-2(THIS-MACHINE)
      *    The Machine Room is there from the start, and makes power.
           MOVE MACHINE-ROOM TO THIS-MACHINE
           MOVE -6.0 TO PRICE-POWER(THIS-MACHINE)
           PERFORM VARYING THIS-MACHINE FROM 1 BY 1
                   UNTIL THIS-MACHINE > 12
               COMPUTE PRICE-COST-1(THIS-MACHINE) = FUNCTION INTEGER(
                       PRICE-COST-1(THIS-MACHINE) * PRICES + 0.5)
               COMPUTE PRICE-COST-2(THIS-MACHINE) = FUNCTION INTEGER(
                       PRICE-COST-2(THIS-MACHINE) * PRICES + 0.5)
           END-PERFORM.

      * What is in the Machine Room on the first morning.
       STOCK-THE-ROOM.
           PERFORM VARYING ITEM-NO FROM 1 BY 1 UNTIL ITEM-NO > 16
               MOVE 0 TO STARTING-STOCK(ITEM-NO)
           END-PERFORM
           MOVE 90 TO STARTING-STOCK(BEAD)
           MOVE 50 TO STARTING-STOCK(WIRE).
