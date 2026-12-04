-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "EmployeeRole" AS ENUM ('COLLECTION_NURSE', 'LAB_TECHNICIAN', 'INVENTORY_OFFICIAL', 'ADMIN');

-- CreateEnum
CREATE TYPE "BloodType" AS ENUM ('A_POS', 'A_NEG', 'B_POS', 'B_NEG', 'AB_POS', 'AB_NEG', 'O_POS', 'O_NEG');

-- CreateEnum
CREATE TYPE "BagStatus" AS ENUM ('PENDING_TEST', 'AVAILABLE', 'RESERVED', 'ISSUED', 'CONTAMINATED', 'EXPIRED', 'DISCARDED');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('RESERVED', 'FULFILLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RequesterType" AS ENUM ('HOSPITAL', 'INDIVIDUAL', 'CLINIC');

-- CreateEnum
CREATE TYPE "RequestUrgency" AS ENUM ('ROUTINE', 'URGENT', 'EMERGENCY');

-- CreateEnum
CREATE TYPE "ReactiveResult" AS ENUM ('NON_REACTIVE', 'REACTIVE');

-- CreateEnum
CREATE TYPE "BinaryTestResult" AS ENUM ('NEGATIVE', 'POSITIVE');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- CreateTable
CREATE TABLE "employees" (
    "id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "EmployeeRole" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "donors" (
    "id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "national_id" TEXT,
    "date_of_birth" TIMESTAMP(3) NOT NULL,
    "gender" "Gender" NOT NULL,
    "address" TEXT,
    "preliminary_blood_type" "BloodType",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "donors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "donor_screenings" (
    "id" TEXT NOT NULL,
    "donor_id" TEXT NOT NULL,
    "screened_by_id" TEXT NOT NULL,
    "weight_kg" DOUBLE PRECISION NOT NULL,
    "hemoglobin" DOUBLE PRECISION NOT NULL,
    "systolic_bp" INTEGER NOT NULL,
    "diastolic_bp" INTEGER NOT NULL,
    "pulse" INTEGER NOT NULL,
    "temperature_c" DOUBLE PRECISION NOT NULL,
    "questionnaire_passed" BOOLEAN NOT NULL,
    "is_eligible" BOOLEAN NOT NULL,
    "deferral_reasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "screened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "donor_screenings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blood_bags" (
    "id" TEXT NOT NULL,
    "bag_code" TEXT NOT NULL,
    "donor_id" TEXT NOT NULL,
    "screening_id" TEXT NOT NULL,
    "collected_by_id" TEXT NOT NULL,
    "blood_type" "BloodType",
    "volume_ml" INTEGER NOT NULL,
    "status" "BagStatus" NOT NULL DEFAULT 'PENDING_TEST',
    "collected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "request_id" TEXT,
    "discard_reason" TEXT,

    CONSTRAINT "blood_bags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_tests" (
    "id" TEXT NOT NULL,
    "blood_bag_id" TEXT NOT NULL,
    "tested_by_id" TEXT NOT NULL,
    "confirmed_blood_type" "BloodType" NOT NULL,
    "hiv_result" "ReactiveResult" NOT NULL,
    "hbv_result" "ReactiveResult" NOT NULL,
    "hcv_result" "ReactiveResult" NOT NULL,
    "syphilis_result" "ReactiveResult" NOT NULL,
    "malaria_result" "BinaryTestResult" NOT NULL,
    "visual_check_passed" BOOLEAN NOT NULL,
    "is_safe" BOOLEAN NOT NULL,
    "problems" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "tested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lab_tests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blood_requests" (
    "id" TEXT NOT NULL,
    "blood_type" "BloodType" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "requester_type" "RequesterType" NOT NULL,
    "requester_name" TEXT NOT NULL,
    "contact_phone" TEXT NOT NULL,
    "facility_name" TEXT,
    "patient_ref" TEXT,
    "urgency" "RequestUrgency" NOT NULL DEFAULT 'ROUTINE',
    "notes" TEXT,
    "status" "RequestStatus" NOT NULL DEFAULT 'RESERVED',
    "created_by_id" TEXT NOT NULL,
    "fulfilled_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fulfilled_at" TIMESTAMP(3),

    CONSTRAINT "blood_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "donor_screening_standards" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "min_age" INTEGER NOT NULL DEFAULT 18,
    "max_age" INTEGER NOT NULL DEFAULT 65,
    "min_weight_kg" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "min_hemoglobin_male" DOUBLE PRECISION NOT NULL DEFAULT 13.0,
    "min_hemoglobin_female" DOUBLE PRECISION NOT NULL DEFAULT 12.5,
    "min_systolic_bp" INTEGER NOT NULL DEFAULT 90,
    "max_systolic_bp" INTEGER NOT NULL DEFAULT 180,
    "min_diastolic_bp" INTEGER NOT NULL DEFAULT 60,
    "max_diastolic_bp" INTEGER NOT NULL DEFAULT 100,
    "min_pulse" INTEGER NOT NULL DEFAULT 50,
    "max_pulse" INTEGER NOT NULL DEFAULT 100,
    "min_temp_c" DOUBLE PRECISION NOT NULL DEFAULT 36.0,
    "max_temp_c" DOUBLE PRECISION NOT NULL DEFAULT 37.5,
    "updated_by_id" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "donor_screening_standards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lab_test_standards" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "require_hiv_negative" BOOLEAN NOT NULL DEFAULT true,
    "require_hbv_negative" BOOLEAN NOT NULL DEFAULT true,
    "require_hcv_negative" BOOLEAN NOT NULL DEFAULT true,
    "require_syphilis_negative" BOOLEAN NOT NULL DEFAULT true,
    "require_malaria_negative" BOOLEAN NOT NULL DEFAULT true,
    "require_visual_pass" BOOLEAN NOT NULL DEFAULT true,
    "default_shelf_life_days" INTEGER NOT NULL DEFAULT 35,
    "low_stock_threshold" INTEGER NOT NULL DEFAULT 5,
    "updated_by_id" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lab_test_standards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "employees_username_key" ON "employees"("username");

-- CreateIndex
CREATE INDEX "donors_phone_idx" ON "donors"("phone");

-- CreateIndex
CREATE INDEX "donor_screenings_donor_id_idx" ON "donor_screenings"("donor_id");

-- CreateIndex
CREATE INDEX "donor_screenings_screened_by_id_idx" ON "donor_screenings"("screened_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "blood_bags_bag_code_key" ON "blood_bags"("bag_code");

-- CreateIndex
CREATE UNIQUE INDEX "blood_bags_screening_id_key" ON "blood_bags"("screening_id");

-- CreateIndex
CREATE INDEX "blood_bags_status_blood_type_expires_at_idx" ON "blood_bags"("status", "blood_type", "expires_at");

-- CreateIndex
CREATE INDEX "blood_bags_request_id_idx" ON "blood_bags"("request_id");

-- CreateIndex
CREATE UNIQUE INDEX "lab_tests_blood_bag_id_key" ON "lab_tests"("blood_bag_id");

-- CreateIndex
CREATE INDEX "lab_tests_tested_by_id_idx" ON "lab_tests"("tested_by_id");

-- CreateIndex
CREATE INDEX "blood_requests_status_blood_type_idx" ON "blood_requests"("status", "blood_type");

-- CreateIndex
CREATE INDEX "blood_requests_created_by_id_idx" ON "blood_requests"("created_by_id");

-- AddForeignKey
ALTER TABLE "donor_screenings" ADD CONSTRAINT "donor_screenings_donor_id_fkey" FOREIGN KEY ("donor_id") REFERENCES "donors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "donor_screenings" ADD CONSTRAINT "donor_screenings_screened_by_id_fkey" FOREIGN KEY ("screened_by_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blood_bags" ADD CONSTRAINT "blood_bags_donor_id_fkey" FOREIGN KEY ("donor_id") REFERENCES "donors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blood_bags" ADD CONSTRAINT "blood_bags_screening_id_fkey" FOREIGN KEY ("screening_id") REFERENCES "donor_screenings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blood_bags" ADD CONSTRAINT "blood_bags_collected_by_id_fkey" FOREIGN KEY ("collected_by_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blood_bags" ADD CONSTRAINT "blood_bags_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "blood_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_tests" ADD CONSTRAINT "lab_tests_blood_bag_id_fkey" FOREIGN KEY ("blood_bag_id") REFERENCES "blood_bags"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_tests" ADD CONSTRAINT "lab_tests_tested_by_id_fkey" FOREIGN KEY ("tested_by_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blood_requests" ADD CONSTRAINT "blood_requests_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blood_requests" ADD CONSTRAINT "blood_requests_fulfilled_by_id_fkey" FOREIGN KEY ("fulfilled_by_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "donor_screening_standards" ADD CONSTRAINT "donor_screening_standards_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_test_standards" ADD CONSTRAINT "lab_test_standards_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

