# NenQuiz record guide

Applies to one history event record from the quiz fact base.

## R1 · Required fields
A record is complete only when it has all of these fields: id, description, year, fame_tier, source.

## R2 · First missing field
If the record is not complete under R1, name the first field in R1's list that is missing or empty.

## R3 · Status
A complete record gets status ready under rule R1. An incomplete record gets status needs_info under rule R2, with one specific question asking for the first missing field.
