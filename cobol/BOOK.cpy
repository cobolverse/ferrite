      * BOOK: the recipe book, the studies and the price of every
      * machine, as RECIPES writes them and PLANT reads them.
       01 BOOK.
          05 RECIPE-COUNT          PIC S9(4) COMP-5.
          05 RECIPE OCCURS 24 TIMES.
             10 RECIPE-MACHINE     PIC S9(4) COMP-5.
             10 RECIPE-SECONDS     COMP-1.
             10 RECIPE-OUT         PIC S9(4) COMP-5.
             10 RECIPE-OUT-COUNT   PIC S9(4) COMP-5.
             10 RECIPE-IN-1        PIC S9(4) COMP-5.
             10 RECIPE-IN-1-COUNT  PIC S9(4) COMP-5.
             10 RECIPE-IN-2        PIC S9(4) COMP-5.
             10 RECIPE-IN-2-COUNT  PIC S9(4) COMP-5.
             10 RECIPE-IN-3        PIC S9(4) COMP-5.
             10 RECIPE-IN-3-COUNT  PIC S9(4) COMP-5.
             10 RECIPE-STUDY       PIC S9(4) COMP-5.
          05 STUDY-COUNT           PIC S9(4) COMP-5.
          05 STUDY OCCURS 24 TIMES.
             10 STUDY-AFTER        PIC S9(4) COMP-5.
             10 STUDY-ITEM-1       PIC S9(4) COMP-5.
             10 STUDY-COST-1       PIC S9(5) COMP-5.
             10 STUDY-ITEM-2       PIC S9(4) COMP-5.
             10 STUDY-COST-2       PIC S9(5) COMP-5.
             10 STUDY-ITEM-3       PIC S9(4) COMP-5.
             10 STUDY-COST-3       PIC S9(5) COMP-5.
             10 STUDY-GIVES-1      PIC S9(4) COMP-5.
             10 STUDY-GIVES-2      PIC S9(4) COMP-5.
             10 STUDY-BETTER       PIC S9(4) COMP-5.
             10 STUDY-BY           COMP-1.
          05 PRICE OCCURS 12 TIMES.
             10 PRICE-ITEM-1       PIC S9(4) COMP-5.
             10 PRICE-COST-1       PIC S9(5) COMP-5.
             10 PRICE-ITEM-2       PIC S9(4) COMP-5.
             10 PRICE-COST-2       PIC S9(5) COMP-5.
             10 PRICE-POWER        COMP-1.
             10 PRICE-STUDY        PIC S9(4) COMP-5.
          05 STARTING-STOCK OCCURS 16 TIMES PIC S9(5) COMP-5.
