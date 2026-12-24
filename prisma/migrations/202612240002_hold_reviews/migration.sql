-- CreateTable
CREATE TABLE `HoldReview` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `source` ENUM('REGISTRATION', 'ASSESSMENT') NOT NULL,
    `hold` VARCHAR(32) NOT NULL,
    `reasons` JSON NOT NULL,
    `decision` ENUM('KEEP_HOLD', 'RESOLVE') NOT NULL,
    `note` TEXT NOT NULL,
    `evidence` TEXT NULL,
    `clientMessage` TEXT NULL,
    `reviewerId` VARCHAR(191) NOT NULL,
    `reviewerEmail` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `HoldReview_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `HoldReview` ADD CONSTRAINT `HoldReview_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
