-- CreateTable
CREATE TABLE `WorkoutReport` (
    `id` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NOT NULL,
    `kind` ENUM('NOTE', 'PAIN') NOT NULL,
    `slotId` VARCHAR(64) NOT NULL,
    `exerciseId` VARCHAR(64) NOT NULL,
    `exerciseName` VARCHAR(128) NOT NULL,
    `body` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewedAt` DATETIME(3) NULL,
    `reviewNote` TEXT NULL,
    `reviewerId` VARCHAR(191) NULL,
    `reviewerEmail` VARCHAR(191) NULL,

    INDEX `WorkoutReport_sessionId_createdAt_idx`(`sessionId`, `createdAt`),
    INDEX `WorkoutReport_kind_reviewedAt_idx`(`kind`, `reviewedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `WorkoutReport` ADD CONSTRAINT `WorkoutReport_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `ClientWorkoutSession`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

