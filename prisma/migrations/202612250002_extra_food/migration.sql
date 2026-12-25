-- CreateTable
CREATE TABLE `ExtraFood` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `date` VARCHAR(10) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `grams` DECIMAL(7, 1) NOT NULL,
    `state` VARCHAR(60) NULL,
    `requestId` CHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `removedAt` DATETIME(3) NULL,

    INDEX `ExtraFood_userId_date_idx`(`userId`, `date`),
    UNIQUE INDEX `ExtraFood_userId_requestId_key`(`userId`, `requestId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ExtraFood` ADD CONSTRAINT `ExtraFood_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
