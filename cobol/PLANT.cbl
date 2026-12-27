       IDENTIFICATION DIVISION.
       PROGRAM-ID. PLANT.
      *----------------------------------------------------------------
      * One tick of the works, ten times a second, on the CPU. First
      * it adds up the power: what the Machine Room, the vanes and the
      * dynamos can make, and what every machine that has its inputs
      * wants. If there is not enough, every machine slows by the same
      * share. Then every bore, kiln and loom gets on with its recipe,
      * and every reader takes a thing out of the Machine Room.
      *
      * The belts are the page's: they bring a machine what it needs,
      * and take away what it makes, from M-HELD and M-MADE.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it plays.
       01 OVERTIME                 COMP-1 VALUE 1.
          88 OVERTIME-RANGE        VALUE 0.25 THRU 4.
       01 OUTPUT-ROOM              PIC S9(4) COMP-5 VALUE 6.
          88 OUTPUT-ROOM-RANGE     VALUE 1 THRU 50.
       01 READ-SECONDS             COMP-1 VALUE 0.4.
          88 READ-SECONDS-RANGE    VALUE 0.05 THRU 4.
       01 FREE-POWER               COMP-1 VALUE 0.
          88 FREE-POWER-RANGE      VALUE 0 THRU 100.
      * A reader leaves this many of its thing in the Machine Room, so
      * that there is always some to build with.
       01 KEEP-BACK                PIC S9(5) COMP-5 VALUE 60.
          88 KEEP-BACK-RANGE       VALUE 0 THRU 500.
       COPY THINGS.
       LOCAL-STORAGE SECTION.
       01 M-NO                     PIC S9(5) COMP-5.
       01 R-NO                     PIC S9(4) COMP-5.
       01 THIS-KIND                PIC S9(4) COMP-5.
       01 READY                    PIC 9 COMP-5.
       01 DYNAMO-ROOM              COMP-1.
       01 DYNAMO-LOAD              COMP-1.
       01 SPEED                    COMP-1.
       01 STEP-ON                  COMP-1.
       01 ITEM-NO                  PIC S9(4) COMP-5.
       LINKAGE SECTION.
       COPY BOOK.
       01 FLOOR.
          05 TICK-SECONDS          COMP-1.
          05 WIND                  COMP-1.
          05 MACHINE-COUNT         PIC S9(5) COMP-5.
          05 MACHINE OCCURS 1500 TIMES.
             10 M-KIND             PIC S9(4) COMP-5.
             10 M-RECIPE           PIC S9(4) COMP-5.
             10 M-PROGRESS         COMP-1.
             10 M-HELD-1           PIC S9(4) COMP-5.
             10 M-HELD-2           PIC S9(4) COMP-5.
             10 M-HELD-3           PIC S9(4) COMP-5.
             10 M-MADE             PIC S9(4) COMP-5.
             10 M-GROUND           COMP-1.
             10 M-FUEL             COMP-1.
             10 M-WORKING          PIC 9 COMP-5.
       01 STORE.
          05 STOCK OCCURS 16 TIMES PIC S9(7) COMP-5.
          05 MADE-SO-FAR OCCURS 16 TIMES PIC S9(9) COMP-5.
       01 BETTER.
          05 BORE-SPEED            COMP-1.
          05 KILN-SPEED            COMP-1.
          05 LOOM-SPEED            COMP-1.
          05 VANE-SPEED            COMP-1.
       01 GRID.
          05 POWER-MADE            COMP-1.
          05 POWER-WANTED          COMP-1.
          05 POWER-SHARE           COMP-1.
       PROCEDURE DIVISION USING BOOK FLOOR STORE BETTER GRID.
       ONE-TICK.
           PERFORM ADD-UP-THE-POWER
           PERFORM VARYING M-NO FROM 1 BY 1 UNTIL M-NO > MACHINE-COUNT
               MOVE M-KIND(M-NO) TO THIS-KIND
               MOVE 0 TO M-WORKING(M-NO)
               EVALUATE THIS-KIND
                   WHEN BORE
                   WHEN KILN
                   WHEN LOOM
                       PERFORM WORK-THE-RECIPE
                   WHEN READER
                       PERFORM READ-FROM-THE-ROOM
                   WHEN DYNAMO
                       PERFORM BURN-THE-PEAT
                   WHEN VANE
                       IF WIND > 0
                           MOVE 1 TO M-WORKING(M-NO)
                       END-IF
                   WHEN OTHER
                       CONTINUE
               END-EVALUATE
           END-PERFORM
           GOBACK.

      * What can be made, and what is wanted. A dynamo only burns as
      * hard as it has to, to make up what the rest can't.
       ADD-UP-THE-POWER.
           MOVE FREE-POWER TO POWER-MADE
           MOVE 0 TO POWER-WANTED DYNAMO-ROOM DYNAMO-LOAD
           PERFORM VARYING M-NO FROM 1 BY 1 UNTIL M-NO > MACHINE-COUNT
               MOVE M-KIND(M-NO) TO THIS-KIND
               EVALUATE THIS-KIND
                   WHEN MACHINE-ROOM
                       COMPUTE POWER-MADE = POWER-MADE
                               - PRICE-POWER(MACHINE-ROOM)
                   WHEN VANE
                       COMPUTE POWER-MADE = POWER-MADE
                               - PRICE-POWER(VANE) * WIND * VANE-SPEED
                   WHEN DYNAMO
                       IF M-FUEL(M-NO) > 0 OR M-HELD-1(M-NO) > 0
                           COMPUTE DYNAMO-ROOM = DYNAMO-ROOM
                                   - PRICE-POWER(DYNAMO)
                       END-IF
                   WHEN BORE
                   WHEN KILN
                   WHEN LOOM
                       PERFORM SEE-IF-READY
                       IF READY = 1
                           ADD PRICE-POWER(THIS-KIND) TO POWER-WANTED
                       END-IF
                   WHEN READER
                       IF M-MADE(M-NO) < 2 AND M-RECIPE(M-NO) > 0
                           IF STOCK(M-RECIPE(M-NO)) > KEEP-BACK
                               ADD PRICE-POWER(READER) TO POWER-WANTED
                           END-IF
                       END-IF
                   WHEN OTHER
                       CONTINUE
               END-EVALUATE
           END-PERFORM
           IF POWER-WANTED > POWER-MADE AND DYNAMO-ROOM > 0
               COMPUTE DYNAMO-LOAD = FUNCTION MIN(1,
                       (POWER-WANTED - POWER-MADE) / DYNAMO-ROOM)
               COMPUTE POWER-MADE = POWER-MADE
                                  + DYNAMO-ROOM * DYNAMO-LOAD
           END-IF
           IF POWER-WANTED > 0
               COMPUTE POWER-SHARE = FUNCTION MIN(1,
                       POWER-MADE / POWER-WANTED)
           ELSE
               MOVE 1 TO POWER-SHARE
           END-IF.

      * A machine is ready if it is halfway through its recipe, or
      * has every input and room for what it makes.
       SEE-IF-READY.
           MOVE 0 TO READY
           MOVE M-RECIPE(M-NO) TO R-NO
           IF R-NO < 1 OR R-NO > RECIPE-COUNT
               EXIT PARAGRAPH
           END-IF
           IF RECIPE-MACHINE(R-NO) NOT = M-KIND(M-NO)
               EXIT PARAGRAPH
           END-IF
           IF M-PROGRESS(M-NO) > 0
               MOVE 1 TO READY
               EXIT PARAGRAPH
           END-IF
           IF M-HELD-1(M-NO) >= RECIPE-IN-1-COUNT(R-NO)
              AND M-HELD-2(M-NO) >= RECIPE-IN-2-COUNT(R-NO)
              AND M-HELD-3(M-NO) >= RECIPE-IN-3-COUNT(R-NO)
              AND M-MADE(M-NO) + RECIPE-OUT-COUNT(R-NO)
                  <= OUTPUT-ROOM
               MOVE 1 TO READY
           END-IF.

       WORK-THE-RECIPE.
           PERFORM SEE-IF-READY
           IF READY = 0
               EXIT PARAGRAPH
           END-IF
           IF M-PROGRESS(M-NO) = 0
               SUBTRACT RECIPE-IN-1-COUNT(R-NO) FROM M-HELD-1(M-NO)
               SUBTRACT RECIPE-IN-2-COUNT(R-NO) FROM M-HELD-2(M-NO)
               SUBTRACT RECIPE-IN-3-COUNT(R-NO) FROM M-HELD-3(M-NO)
           END-IF
           EVALUATE THIS-KIND
               WHEN BORE
                   COMPUTE SPEED = BORE-SPEED * M-GROUND(M-NO)
               WHEN KILN
                   MOVE KILN-SPEED TO SPEED
               WHEN OTHER
                   MOVE LOOM-SPEED TO SPEED
           END-EVALUATE
           COMPUTE STEP-ON = TICK-SECONDS * POWER-SHARE * SPEED
                           * OVERTIME / RECIPE-SECONDS(R-NO)
           COMPUTE M-PROGRESS(M-NO) = M-PROGRESS(M-NO)
                                    + FUNCTION MAX(STEP-ON, 0.000001)
           MOVE 1 TO M-WORKING(M-NO)
           IF M-PROGRESS(M-NO) >= 1
               ADD RECIPE-OUT-COUNT(R-NO) TO M-MADE(M-NO)
               MOVE RECIPE-OUT(R-NO) TO ITEM-NO
               IF ITEM-NO > 0
                   ADD RECIPE-OUT-COUNT(R-NO) TO MADE-SO-FAR(ITEM-NO)
               END-IF
               MOVE 0 TO M-PROGRESS(M-NO)
           END-IF.

      * A reader puts one of the things it was set to read on its
      * belt every READ-SECONDS, while the Machine Room has more than
      * KEEP-BACK of it.
       READ-FROM-THE-ROOM.
           MOVE M-RECIPE(M-NO) TO ITEM-NO
           IF ITEM-NO < 1 OR ITEM-NO > 16 OR M-MADE(M-NO) >= 2
               EXIT PARAGRAPH
           END-IF
           IF STOCK(ITEM-NO) <= KEEP-BACK
               EXIT PARAGRAPH
           END-IF
           MOVE 1 TO M-WORKING(M-NO)
           COMPUTE M-PROGRESS(M-NO) = M-PROGRESS(M-NO)
                   + TICK-SECONDS * POWER-SHARE * OVERTIME
                   / READ-SECONDS
           IF M-PROGRESS(M-NO) >= 1
               SUBTRACT 1 FROM STOCK(ITEM-NO)
               ADD 1 TO M-MADE(M-NO)
               MOVE 0 TO M-PROGRESS(M-NO)
           END-IF.

      * A dynamo takes a new peat when the last has burnt away, and
      * burns it only as hard as the works need.
       BURN-THE-PEAT.
           IF DYNAMO-LOAD <= 0
               EXIT PARAGRAPH
           END-IF
           IF M-FUEL(M-NO) <= 0 AND M-HELD-1(M-NO) > 0
               SUBTRACT 1 FROM M-HELD-1(M-NO)
               MOVE 8 TO M-FUEL(M-NO)
               PERFORM VARYING R-NO FROM 1 BY 1
                       UNTIL R-NO > RECIPE-COUNT
                   IF RECIPE-MACHINE(R-NO) = DYNAMO
                       MOVE RECIPE-SECONDS(R-NO) TO M-FUEL(M-NO)
                   END-IF
               END-PERFORM
           END-IF
           IF M-FUEL(M-NO) > 0
               COMPUTE M-FUEL(M-NO) = M-FUEL(M-NO)
                       - TICK-SECONDS * DYNAMO-LOAD * OVERTIME
               MOVE 1 TO M-WORKING(M-NO)
           END-IF.
