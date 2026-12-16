-- AlterTable
ALTER TABLE "GameInvite" ADD COLUMN     "clockIncrementMs" INTEGER,
ADD COLUMN     "clockInitialMs" INTEGER;

-- AlterTable
ALTER TABLE "Game" ADD COLUMN     "blackClockMs" INTEGER,
ADD COLUMN     "clockIncrementMs" INTEGER,
ADD COLUMN     "clockInitialMs" INTEGER,
ADD COLUMN     "turnStartedAt" TIMESTAMP(3),
ADD COLUMN     "whiteClockMs" INTEGER;

