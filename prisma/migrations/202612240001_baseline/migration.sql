-- CreateTable
CREATE TABLE `User` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(255) NULL,
    `role` ENUM('CLIENT', 'COACH') NOT NULL DEFAULT 'CLIENT',
    `timeZone` VARCHAR(64) NOT NULL DEFAULT 'Africa/Lagos',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `User_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Session` (
    `tokenHash` CHAR(64) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,

    INDEX `Session_userId_expiresAt_idx`(`userId`, `expiresAt`),
    PRIMARY KEY (`tokenHash`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AuthChallenge` (
    `id` VARCHAR(191) NOT NULL,
    `identifier` VARCHAR(191) NOT NULL,
    `codeHash` VARCHAR(128) NOT NULL,
    `challengeType` ENUM('CLIENT_EMAIL_OTP', 'COACH_MFA') NOT NULL DEFAULT 'CLIENT_EMAIL_OTP',
    `expiresAt` DATETIME(3) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `maxAttempts` INTEGER NOT NULL DEFAULT 5,
    `consumedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AuthChallenge_identifier_challengeType_expiresAt_idx`(`identifier`, `challengeType`, `expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PendingRegistration` (
    `tokenHash` CHAR(64) NOT NULL,
    `identifier` VARCHAR(191) NOT NULL,
    `answers` JSON NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PendingRegistration_identifier_idx`(`identifier`),
    INDEX `PendingRegistration_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`tokenHash`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Observation` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `metric` ENUM('BODYWEIGHT_KG', 'WAIST_CM') NOT NULL,
    `value` DECIMAL(8, 3) NOT NULL,
    `measuredAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `voidedAt` DATETIME(3) NULL,
    `requestId` CHAR(36) NOT NULL,
    `payloadHash` CHAR(64) NOT NULL,

    INDEX `Observation_userId_metric_measuredAt_id_idx`(`userId`, `metric`, `measuredAt`, `id`),
    UNIQUE INDEX `Observation_userId_requestId_key`(`userId`, `requestId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Exercise` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `variation` VARCHAR(191) NOT NULL,
    `equipment` VARCHAR(191) NOT NULL,
    `loadConvention` VARCHAR(191) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Workout` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `prescriptionId` VARCHAR(191) NULL,
    `scheduledAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,

    INDEX `Workout_userId_completedAt_idx`(`userId`, `completedAt`),
    UNIQUE INDEX `Workout_userId_prescriptionId_key`(`userId`, `prescriptionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `WorkoutSet` (
    `id` VARCHAR(191) NOT NULL,
    `workoutId` VARCHAR(191) NOT NULL,
    `exerciseId` VARCHAR(191) NOT NULL,
    `position` INTEGER NOT NULL,
    `loadKg` DECIMAL(9, 4) NOT NULL,
    `reps` INTEGER NOT NULL,
    `isWarmup` BOOLEAN NOT NULL DEFAULT false,
    `isEstimated` BOOLEAN NOT NULL DEFAULT false,
    `performedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `WorkoutSet_workoutId_position_key`(`workoutId`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AchievementGroup` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `position` INTEGER NOT NULL,

    UNIQUE INDEX `AchievementGroup_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AchievementDefinition` (
    `id` VARCHAR(191) NOT NULL,
    `groupId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `subtitle` VARCHAR(191) NOT NULL,
    `threshold` DECIMAL(14, 8) NULL,
    `unit` VARCHAR(191) NULL,
    `ruleVersion` INTEGER NOT NULL DEFAULT 1,
    `evaluationEnabled` BOOLEAN NOT NULL DEFAULT false,
    `repeatable` BOOLEAN NOT NULL DEFAULT false,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AchievementAward` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `definitionId` VARCHAR(191) NOT NULL,
    `eventKey` VARCHAR(191) NOT NULL,
    `evidence` JSON NOT NULL,
    `ruleVersion` INTEGER NOT NULL,
    `awardedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `confirmedById` VARCHAR(191) NULL,

    UNIQUE INDEX `AchievementAward_userId_definitionId_eventKey_key`(`userId`, `definitionId`, `eventKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CapacityPolicy` (
    `id` VARCHAR(191) NOT NULL DEFAULT 'default',
    `maxActiveClients` INTEGER NOT NULL DEFAULT 10,
    `maxWeeklyOnboardings` INTEGER NOT NULL DEFAULT 3,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CapacityReservation` (
    `id` VARCHAR(191) NOT NULL,
    `token` VARCHAR(64) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'COMMITTED', 'EXPIRED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `weekKey` VARCHAR(16) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `CapacityReservation_token_key`(`token`),
    INDEX `CapacityReservation_userId_status_idx`(`userId`, `status`),
    INDEX `CapacityReservation_weekKey_status_idx`(`weekKey`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Membership` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'ACTIVE_RENEWING', 'NON_RENEWING', 'PAYMENT_ACTION_REQUIRED', 'ENDED') NOT NULL DEFAULT 'PENDING',
    `paidThrough` DATETIME(3) NULL,
    `paystackCustomerCode` VARCHAR(128) NULL,
    `paystackSubscriptionCode` VARCHAR(128) NULL,
    `paystackEmailToken` VARCHAR(128) NULL,
    `planCode` VARCHAR(64) NOT NULL DEFAULT 'PLN_ascend_monthly',
    `priceKobo` INTEGER NOT NULL DEFAULT 4000000,
    `cancelAtPeriodEnd` BOOLEAN NOT NULL DEFAULT false,
    `cancelledAt` DATETIME(3) NULL,
    `priorityMessagesRemaining` INTEGER NOT NULL DEFAULT 2,
    `reviewsRemaining` INTEGER NOT NULL DEFAULT 2,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Membership_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Payment` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(128) NOT NULL,
    `amountKobo` INTEGER NOT NULL,
    `currency` VARCHAR(8) NOT NULL DEFAULT 'NGN',
    `status` ENUM('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
    `paidAt` DATETIME(3) NULL,
    `channel` VARCHAR(32) NULL,
    `rawMetadata` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Payment_reference_key`(`reference`),
    INDEX `Payment_userId_paidAt_idx`(`userId`, `paidAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProviderEventInbox` (
    `id` VARCHAR(191) NOT NULL,
    `eventHash` VARCHAR(128) NOT NULL,
    `eventType` VARCHAR(64) NOT NULL,
    `payload` JSON NOT NULL,
    `processedAt` DATETIME(3) NULL,
    `outcome` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ProviderEventInbox_eventHash_key`(`eventHash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `WaitlistEntry` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `status` ENUM('WAITING', 'INVITED', 'DECLINED', 'EXPIRED') NOT NULL DEFAULT 'WAITING',
    `optInProof` JSON NULL,
    `invitedAt` DATETIME(3) NULL,
    `expiresAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `WaitlistEntry_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RegistrantScreening` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `firstName` VARCHAR(64) NOT NULL,
    `whatsappNumber` VARCHAR(32) NOT NULL,
    `mainGoal` VARCHAR(64) NOT NULL,
    `gymExperience` VARCHAR(64) NOT NULL,
    `trainingLocation` VARCHAR(64) NOT NULL,
    `daysPerWeek` VARCHAR(32) NOT NULL,
    `ageRange` VARCHAR(32) NOT NULL,
    `medicalClearance` VARCHAR(32) NOT NULL,
    `readySevenDays` VARCHAR(16) NOT NULL,
    `eligibility` ENUM('CLEAR', 'UNDER_16', 'GUARDIAN_PENDING', 'SAFETY_HOLD', 'EQUIPMENT_HOLD', 'NOT_READY', 'CAPACITY_WAIT') NOT NULL DEFAULT 'CLEAR',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `RegistrantScreening_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClientAssessment` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `status` ENUM('NOT_STARTED', 'IN_PROGRESS', 'SAFETY_HELD', 'SUBMITTED', 'APPROVED') NOT NULL DEFAULT 'NOT_STARTED',
    `safetyFlags` JSON NULL,
    `deliveryDueAt` DATETIME(3) NULL,
    `submittedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ClientAssessment_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AssessmentStageData` (
    `id` VARCHAR(191) NOT NULL,
    `assessmentId` VARCHAR(191) NOT NULL,
    `stageCode` VARCHAR(16) NOT NULL,
    `data` JSON NOT NULL,
    `completedAt` DATETIME(3) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `AssessmentStageData_assessmentId_stageCode_key`(`assessmentId`, `stageCode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DailyMealLog` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `date` VARCHAR(10) NOT NULL,
    `mealType` ENUM('BREAKFAST', 'LUNCH', 'DINNER', 'SNACK') NOT NULL,
    `mealName` VARCHAR(64) NOT NULL,
    `programmeVersion` VARCHAR(32) NULL,
    `programmeDraftId` VARCHAR(191) NULL,
    `status` ENUM('NOT_RECORDED', 'PLANNED', 'CHANGED', 'SKIPPED') NOT NULL DEFAULT 'NOT_RECORDED',
    `customFoods` JSON NULL,
    `notes` TEXT NULL,
    `recordedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `DailyMealLog_userId_date_idx`(`userId`, `date`),
    INDEX `DailyMealLog_programmeDraftId_idx`(`programmeDraftId`),
    UNIQUE INDEX `DailyMealLog_userId_date_mealType_key`(`userId`, `date`, `mealType`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MealAuditLog` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `date` VARCHAR(10) NOT NULL,
    `mealType` ENUM('BREAKFAST', 'LUNCH', 'DINNER', 'SNACK') NOT NULL,
    `action` VARCHAR(32) NOT NULL,
    `previousStatus` ENUM('NOT_RECORDED', 'PLANNED', 'CHANGED', 'SKIPPED') NULL,
    `newStatus` ENUM('NOT_RECORDED', 'PLANNED', 'CHANGED', 'SKIPPED') NOT NULL,
    `programmeVersion` VARCHAR(32) NULL,
    `payload` JSON NULL,
    `recordedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MealAuditLog_userId_date_idx`(`userId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `NutritionTarget` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `kcal` INTEGER NOT NULL DEFAULT 2200,
    `proteinGrams` INTEGER NOT NULL DEFAULT 135,
    `carbsGrams` INTEGER NOT NULL DEFAULT 250,
    `fatGrams` INTEGER NOT NULL DEFAULT 75,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `NutritionTarget_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ExerciseSwap` (
    `id` VARCHAR(191) NOT NULL,
    `sourceExerciseId` VARCHAR(191) NOT NULL,
    `swappedExerciseId` VARCHAR(191) NOT NULL,
    `swapName` VARCHAR(128) NOT NULL,
    `note` TEXT NOT NULL,
    `isCoachApproved` BOOLEAN NOT NULL DEFAULT true,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClientWorkoutSession` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `workoutId` VARCHAR(64) NOT NULL,
    `workoutName` VARCHAR(128) NOT NULL,
    `programmeVersion` VARCHAR(32) NULL,
    `programmeDraftId` VARCHAR(191) NULL,
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `completedAt` DATETIME(3) NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'IN_PROGRESS',
    `notes` TEXT NULL,

    INDEX `ClientWorkoutSession_userId_startedAt_idx`(`userId`, `startedAt`),
    INDEX `ClientWorkoutSession_programmeDraftId_idx`(`programmeDraftId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClientWorkoutSetLog` (
    `id` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NOT NULL,
    `exerciseId` VARCHAR(64) NOT NULL,
    `exerciseName` VARCHAR(128) NOT NULL,
    `targetExerciseId` VARCHAR(64) NULL,
    `slotId` VARCHAR(64) NOT NULL DEFAULT '',
    `isSwap` BOOLEAN NOT NULL DEFAULT false,
    `setIndex` INTEGER NOT NULL,
    `isWarmup` BOOLEAN NOT NULL DEFAULT false,
    `weightKg` DECIMAL(6, 2) NOT NULL,
    `reps` INTEGER NOT NULL,
    `completed` BOOLEAN NOT NULL DEFAULT true,
    `loggedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ClientWorkoutSetLog_sessionId_exerciseId_idx`(`sessionId`, `exerciseId`),
    UNIQUE INDEX `ClientWorkoutSetLog_sessionId_slotId_setIndex_isWarmup_key`(`sessionId`, `slotId`, `setIndex`, `isWarmup`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProgrammeDraft` (
    `id` VARCHAR(191) NOT NULL,
    `clientUserId` VARCHAR(191) NOT NULL,
    `version` VARCHAR(32) NOT NULL,
    `isPublished` BOOLEAN NOT NULL DEFAULT false,
    `trainingJson` JSON NOT NULL,
    `nutritionJson` JSON NOT NULL,
    `coachNotes` TEXT NULL,
    `publishedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ProgrammeDraft_clientUserId_isPublished_idx`(`clientUserId`, `isPublished`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CoachingCheckIn` (
    `id` VARCHAR(191) NOT NULL,
    `clientUserId` VARCHAR(191) NOT NULL,
    `scheduledDate` DATETIME(3) NOT NULL,
    `submittedAt` DATETIME(3) NULL,
    `clientNotes` TEXT NULL,
    `coachDecision` VARCHAR(64) NULL,
    `coachFeedback` TEXT NULL,
    `reviewedAt` DATETIME(3) NULL,
    `status` ENUM('SCHEDULED', 'SUBMITTED', 'REVIEWED', 'MISSED') NOT NULL DEFAULT 'SCHEDULED',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `CoachingCheckIn_clientUserId_scheduledDate_idx`(`clientUserId`, `scheduledDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PriorityMessage` (
    `id` VARCHAR(191) NOT NULL,
    `clientUserId` VARCHAR(191) NOT NULL,
    `subject` VARCHAR(128) NOT NULL,
    `body` TEXT NOT NULL,
    `reply` TEXT NULL,
    `repliedAt` DATETIME(3) NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'OPEN',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PriorityMessage_clientUserId_status_idx`(`clientUserId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Session` ADD CONSTRAINT `Session_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Observation` ADD CONSTRAINT `Observation_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Workout` ADD CONSTRAINT `Workout_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WorkoutSet` ADD CONSTRAINT `WorkoutSet_workoutId_fkey` FOREIGN KEY (`workoutId`) REFERENCES `Workout`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WorkoutSet` ADD CONSTRAINT `WorkoutSet_exerciseId_fkey` FOREIGN KEY (`exerciseId`) REFERENCES `Exercise`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AchievementDefinition` ADD CONSTRAINT `AchievementDefinition_groupId_fkey` FOREIGN KEY (`groupId`) REFERENCES `AchievementGroup`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AchievementAward` ADD CONSTRAINT `AchievementAward_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AchievementAward` ADD CONSTRAINT `AchievementAward_definitionId_fkey` FOREIGN KEY (`definitionId`) REFERENCES `AchievementDefinition`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CapacityReservation` ADD CONSTRAINT `CapacityReservation_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Membership` ADD CONSTRAINT `Membership_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WaitlistEntry` ADD CONSTRAINT `WaitlistEntry_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RegistrantScreening` ADD CONSTRAINT `RegistrantScreening_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientAssessment` ADD CONSTRAINT `ClientAssessment_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AssessmentStageData` ADD CONSTRAINT `AssessmentStageData_assessmentId_fkey` FOREIGN KEY (`assessmentId`) REFERENCES `ClientAssessment`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DailyMealLog` ADD CONSTRAINT `DailyMealLog_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DailyMealLog` ADD CONSTRAINT `DailyMealLog_programmeDraftId_fkey` FOREIGN KEY (`programmeDraftId`) REFERENCES `ProgrammeDraft`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `NutritionTarget` ADD CONSTRAINT `NutritionTarget_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientWorkoutSession` ADD CONSTRAINT `ClientWorkoutSession_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientWorkoutSession` ADD CONSTRAINT `ClientWorkoutSession_programmeDraftId_fkey` FOREIGN KEY (`programmeDraftId`) REFERENCES `ProgrammeDraft`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientWorkoutSetLog` ADD CONSTRAINT `ClientWorkoutSetLog_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `ClientWorkoutSession`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProgrammeDraft` ADD CONSTRAINT `ProgrammeDraft_clientUserId_fkey` FOREIGN KEY (`clientUserId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CoachingCheckIn` ADD CONSTRAINT `CoachingCheckIn_clientUserId_fkey` FOREIGN KEY (`clientUserId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PriorityMessage` ADD CONSTRAINT `PriorityMessage_clientUserId_fkey` FOREIGN KEY (`clientUserId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

