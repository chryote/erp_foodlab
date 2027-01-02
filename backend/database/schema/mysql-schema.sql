/*M!999999\- enable the sandbox mode */ 
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*M!100616 SET @OLD_NOTE_VERBOSITY=@@NOTE_VERBOSITY, NOTE_VERBOSITY=0 */;
DROP TABLE IF EXISTS `brands`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `brands` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `brands_name_active_unique` (`name`,`active_flag`),
  KEY `brands_del_name_id_idx` (`deleted_at`,`name`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `cache`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `cache` (
  `key` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `value` mediumtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `expiration` int NOT NULL,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `cache_locks`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `cache_locks` (
  `key` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `owner` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `expiration` int NOT NULL,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `capital_companies`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `capital_companies` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `user_id` bigint unsigned DEFAULT NULL,
  `stakeholder_name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `bank_name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bank_account_number` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `capital` decimal(18,2) NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `capital_companies_company_stakeholder_active_unique` (`company_id`,`stakeholder_name`,`active_flag`),
  KEY `capital_companies_stakeholder_name_index` (`stakeholder_name`),
  KEY `capital_companies_company_deleted_idx` (`company_id`,`deleted_at`),
  KEY `capital_companies_deleted_id_idx` (`deleted_at`,`id`),
  KEY `capital_companies_user_deleted_idx` (`user_id`,`deleted_at`),
  CONSTRAINT `capital_companies_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `capital_companies_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `capital_company_transfers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `capital_company_transfers` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `capital_company_id` bigint unsigned NOT NULL,
  `company_bank_account_id` bigint unsigned DEFAULT NULL,
  `payment_method` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` decimal(18,2) NOT NULL,
  `notes` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `cct_capital_del_id_idx` (`capital_company_id`,`deleted_at`,`id`),
  KEY `cct_bank_del_id_idx` (`company_bank_account_id`,`deleted_at`,`id`),
  CONSTRAINT `capital_company_transfers_capital_company_id_foreign` FOREIGN KEY (`capital_company_id`) REFERENCES `capital_companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `capital_company_transfers_company_bank_account_id_foreign` FOREIGN KEY (`company_bank_account_id`) REFERENCES `company_bank_accounts` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `companies`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `companies` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `series` int unsigned NOT NULL DEFAULT '1',
  `type` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Utama',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `companies_name_series_active_unique` (`name`,`series`,`active_flag`),
  KEY `companies_deleted_at_index` (`deleted_at`),
  KEY `companies_name_index` (`name`),
  KEY `companies_del_type_id_idx` (`deleted_at`,`type`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `company_assets`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `company_assets` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `asset_date` date NOT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` int unsigned NOT NULL DEFAULT '1',
  `price_per_unit` decimal(18,2) NOT NULL DEFAULT '0.00',
  `total_price` decimal(18,2) NOT NULL DEFAULT '0.00',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `company_assets_company_id_asset_date_index` (`company_id`,`asset_date`),
  KEY `company_assets_asset_date_index` (`asset_date`),
  KEY `company_assets_name_index` (`name`),
  KEY `company_assets_comp_del_date_id_idx` (`company_id`,`deleted_at`,`asset_date`,`id`),
  KEY `company_assets_del_date_id_idx` (`deleted_at`,`asset_date`,`id`),
  CONSTRAINT `company_assets_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `company_bank_accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `company_bank_accounts` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `bank_provider` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `account_number` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `company_bank_accounts_company_provider_num_active_unique` (`company_id`,`bank_provider`,`account_number`,`active_flag`),
  KEY `cba_comp_del_id_idx` (`company_id`,`deleted_at`,`id`),
  KEY `cba_del_provider_id_idx` (`deleted_at`,`bank_provider`,`id`),
  CONSTRAINT `company_bank_accounts_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `competitor_places`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `competitor_places` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `competitor_id` bigint unsigned NOT NULL,
  `google_place_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `address` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `rating` decimal(3,2) DEFAULT NULL,
  `user_ratings_total` int unsigned DEFAULT NULL,
  `business_status` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `price_level` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `open_now` tinyint(1) DEFAULT NULL,
  `weekday_hours` json DEFAULT NULL,
  `plus_code` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `types` json DEFAULT NULL,
  `maps_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `provinsi_name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Belum diketahui',
  `kabupaten_name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Belum diketahui',
  `kecamatan_name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Belum diketahui',
  `kelurahan_name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Belum diketahui',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `cp_comp_google_active_unique` (`competitor_id`,`google_place_id`,`active_flag`),
  KEY `cp_comp_del_id_idx` (`competitor_id`,`deleted_at`,`id`),
  KEY `cp_del_comp_prov_id_idx` (`deleted_at`,`competitor_id`,`provinsi_name`,`id`),
  CONSTRAINT `cp_competitor_id_foreign` FOREIGN KEY (`competitor_id`) REFERENCES `competitors` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `competitors`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `competitors` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `competitors_name_active_unique` (`name`,`active_flag`),
  KEY `competitors_del_name_id_idx` (`deleted_at`,`name`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `default_packages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `default_packages` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_owner_id` bigint unsigned DEFAULT NULL,
  `brand_name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `company_id` bigint unsigned DEFAULT NULL,
  `packet_vendor_id` bigint unsigned DEFAULT NULL,
  `packet_category_id` bigint unsigned NOT NULL,
  `packet_id` bigint unsigned NOT NULL,
  `item_packet_id` bigint unsigned DEFAULT NULL,
  `price` decimal(18,2) NOT NULL DEFAULT '0.00',
  `weight` decimal(10,2) NOT NULL DEFAULT '0.00',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `dp_owner_brand_vend_cat_ip_active_unique` (`company_owner_id`,`brand_name`,`packet_vendor_id`,`packet_category_id`,`item_packet_id`,`active_flag`),
  UNIQUE KEY `dp_owner_brand_comp_cat_ip_active_unique` (`company_owner_id`,`brand_name`,`company_id`,`packet_category_id`,`item_packet_id`,`active_flag`),
  UNIQUE KEY `dp_owner_brand_vend_cat_pkt_active_unique` (`company_owner_id`,`brand_name`,`packet_vendor_id`,`packet_category_id`,`packet_id`,`active_flag`),
  UNIQUE KEY `dp_owner_brand_comp_cat_pkt_active_unique` (`company_owner_id`,`brand_name`,`company_id`,`packet_category_id`,`packet_id`,`active_flag`),
  KEY `default_packages_packet_vendor_id_foreign` (`packet_vendor_id`),
  KEY `default_packages_packet_category_id_foreign` (`packet_category_id`),
  KEY `default_packages_item_packet_id_foreign` (`item_packet_id`),
  KEY `default_packages_del_brand_id_idx` (`deleted_at`,`brand_name`,`id`),
  KEY `default_packages_del_cat_vendor_idx` (`deleted_at`,`packet_category_id`,`packet_vendor_id`),
  KEY `default_packages_company_id_foreign` (`company_id`),
  KEY `default_packages_packet_id_foreign` (`packet_id`),
  KEY `default_packages_del_cat_comp_idx` (`deleted_at`,`packet_category_id`,`company_id`),
  KEY `default_packages_del_pkt_id_idx` (`deleted_at`,`packet_id`,`id`),
  KEY `dp_owner_del_brand_id_idx` (`company_owner_id`,`deleted_at`,`brand_name`,`id`),
  CONSTRAINT `default_packages_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `default_packages_item_packet_id_foreign` FOREIGN KEY (`item_packet_id`) REFERENCES `item_packet` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `default_packages_packet_category_id_foreign` FOREIGN KEY (`packet_category_id`) REFERENCES `packet_categories` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `default_packages_packet_id_foreign` FOREIGN KEY (`packet_id`) REFERENCES `packets` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `default_packages_packet_vendor_id_foreign` FOREIGN KEY (`packet_vendor_id`) REFERENCES `packet_vendors` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `employee_attendances`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `employee_attendances` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `employee_id` bigint unsigned NOT NULL,
  `employee_shift_id` bigint unsigned DEFAULT NULL,
  `attendance_date` date NOT NULL,
  `clock_in_at` timestamp NULL DEFAULT NULL,
  `clock_out_at` timestamp NULL DEFAULT NULL,
  `late_minutes` smallint unsigned NOT NULL DEFAULT '0',
  `overtime_minutes` smallint unsigned NOT NULL DEFAULT '0',
  `status` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'present',
  `notes` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) STORED,
  PRIMARY KEY (`id`),
  UNIQUE KEY `employee_attendances_company_emp_date_active_unique` (`company_id`,`employee_id`,`attendance_date`,`active_flag`),
  KEY `employee_attendances_employee_shift_id_foreign` (`employee_shift_id`),
  KEY `employee_attendances_company_deleted_idx` (`company_id`,`deleted_at`),
  KEY `employee_attendances_company_date_idx` (`company_id`,`attendance_date`),
  KEY `employee_attendances_emp_date_idx` (`employee_id`,`attendance_date`),
  CONSTRAINT `employee_attendances_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employee_attendances_employee_id_foreign` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employee_attendances_employee_shift_id_foreign` FOREIGN KEY (`employee_shift_id`) REFERENCES `employee_shifts` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `employee_documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `employee_documents` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `employee_id` bigint unsigned NOT NULL,
  `document_type` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `file_url` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `employee_documents_emp_type_active_unique` (`employee_id`,`document_type`,`active_flag`),
  KEY `employee_documents_document_type_index` (`document_type`),
  KEY `employee_documents_emp_deleted_idx` (`employee_id`,`deleted_at`),
  CONSTRAINT `employee_documents_employee_id_foreign` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `employee_positions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `employee_positions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `employee_positions_code_active_unique` (`code`,`active_flag`),
  UNIQUE KEY `employee_positions_name_active_unique` (`name`,`active_flag`),
  KEY `employee_positions_name_index` (`name`),
  KEY `employee_positions_del_name_id_idx` (`deleted_at`,`name`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `employee_shift_assignments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `employee_shift_assignments` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `employee_id` bigint unsigned NOT NULL,
  `employee_shift_id` bigint unsigned NOT NULL,
  `effective_date` date NOT NULL,
  `end_date` date DEFAULT NULL,
  `notes` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) STORED,
  PRIMARY KEY (`id`),
  UNIQUE KEY `employee_shift_assignments_company_emp_eff_active_unique` (`company_id`,`employee_id`,`effective_date`,`active_flag`),
  KEY `employee_shift_assignments_employee_shift_id_foreign` (`employee_shift_id`),
  KEY `employee_shift_assignments_company_deleted_idx` (`company_id`,`deleted_at`),
  KEY `employee_shift_assignments_emp_date_range_idx` (`employee_id`,`effective_date`,`end_date`),
  CONSTRAINT `employee_shift_assignments_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employee_shift_assignments_employee_id_foreign` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employee_shift_assignments_employee_shift_id_foreign` FOREIGN KEY (`employee_shift_id`) REFERENCES `employee_shifts` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `employee_shifts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `employee_shifts` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `code` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL,
  `break_minutes` smallint unsigned NOT NULL DEFAULT '0',
  `grace_period_minutes` smallint unsigned NOT NULL DEFAULT '0',
  `is_overnight` tinyint(1) NOT NULL DEFAULT '0',
  `work_days` json DEFAULT NULL,
  `saturday_start_time` time DEFAULT NULL,
  `saturday_end_time` time DEFAULT NULL,
  `status` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) STORED,
  PRIMARY KEY (`id`),
  UNIQUE KEY `employee_shifts_company_code_active_unique` (`company_id`,`code`,`active_flag`),
  KEY `employee_shifts_company_deleted_idx` (`company_id`,`deleted_at`),
  KEY `employee_shifts_company_status_idx` (`company_id`,`status`),
  CONSTRAINT `employee_shifts_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `employee_team_assignments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `employee_team_assignments` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `employee_team_id` bigint unsigned NOT NULL,
  `employee_id` bigint unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `eta_company_emp_active_unique` (`company_id`,`employee_id`,`active_flag`),
  KEY `employee_team_assignments_employee_id_foreign` (`employee_id`),
  KEY `eta_company_del_team_id_idx` (`company_id`,`deleted_at`,`employee_team_id`,`id`),
  KEY `eta_team_del_id_idx` (`employee_team_id`,`deleted_at`,`id`),
  KEY `eta_del_id_idx` (`deleted_at`,`id`),
  CONSTRAINT `employee_team_assignments_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employee_team_assignments_employee_id_foreign` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employee_team_assignments_employee_team_id_foreign` FOREIGN KEY (`employee_team_id`) REFERENCES `employee_teams` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `employee_teams`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `employee_teams` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `employee_teams_company_name_active_unique` (`company_id`,`name`,`active_flag`),
  KEY `employee_teams_company_del_name_id_idx` (`company_id`,`deleted_at`,`name`,`id`),
  KEY `employee_teams_del_name_id_idx` (`deleted_at`,`name`,`id`),
  CONSTRAINT `employee_teams_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `employees`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `employees` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `employee_type` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'office',
  `user_id` bigint unsigned DEFAULT NULL,
  `employee_position_id` bigint unsigned DEFAULT NULL,
  `employment_status_id` bigint unsigned DEFAULT NULL,
  `payroll_grade_id` bigint unsigned DEFAULT NULL,
  `tax_status_id` bigint unsigned DEFAULT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `photo_url` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nik_ktp` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nickname` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `birth_place` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `birth_date` date DEFAULT NULL,
  `gender` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `religion` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `blood_type` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mother_name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ktp_address` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `domicile_address` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `whatsapp_number` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `emergency_phone_number` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `instagram` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tiktok` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bpjs_ketenagakerjaan` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bpjs_kesehatan` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `npwp_number` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `employee_attendance_code` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_full_attendance` tinyint(1) NOT NULL DEFAULT '0',
  `daily_payroll_amount` decimal(18,2) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `employees_company_nik_active_unique` (`company_id`,`nik_ktp`,`active_flag`),
  UNIQUE KEY `employees_user_active_unique` (`user_id`,`active_flag`),
  KEY `employees_employee_position_id_index` (`employee_position_id`),
  KEY `employees_name_index` (`name`),
  KEY `employees_employment_status_id_index` (`employment_status_id`),
  KEY `employees_payroll_grade_id_index` (`payroll_grade_id`),
  KEY `employees_tax_status_id_index` (`tax_status_id`),
  KEY `employees_employee_attendance_code_index` (`employee_attendance_code`),
  KEY `employees_comp_del_name_id_idx` (`company_id`,`deleted_at`,`name`,`id`),
  KEY `employees_del_name_id_idx` (`deleted_at`,`name`,`id`),
  KEY `employees_comp_del_type_name_id_idx` (`company_id`,`deleted_at`,`employee_type`,`name`,`id`),
  CONSTRAINT `employees_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employees_employee_position_id_foreign` FOREIGN KEY (`employee_position_id`) REFERENCES `employee_positions` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employees_employment_status_id_foreign` FOREIGN KEY (`employment_status_id`) REFERENCES `employment_statuses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employees_payroll_grade_id_foreign` FOREIGN KEY (`payroll_grade_id`) REFERENCES `payroll_grades` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employees_tax_status_id_foreign` FOREIGN KEY (`tax_status_id`) REFERENCES `tax_statuses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employees_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `employment_statuses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `employment_statuses` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `employment_statuses_code_active_unique` (`code`,`active_flag`),
  UNIQUE KEY `employment_statuses_name_active_unique` (`name`,`active_flag`),
  KEY `employment_statuses_name_index` (`name`),
  KEY `employment_statuses_del_name_id_idx` (`deleted_at`,`name`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `expedition_delivery_fees`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `expedition_delivery_fees` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `expedition_id` bigint unsigned NOT NULL,
  `provinsi_id` bigint unsigned NOT NULL,
  `kabupaten_kota_id` bigint unsigned DEFAULT NULL,
  `min_weight` decimal(10,2) NOT NULL DEFAULT '0.00',
  `max_weight` decimal(10,2) DEFAULT NULL,
  `delivery_fee` decimal(18,2) NOT NULL DEFAULT '0.00',
  `estimasi` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `edf_exp_prov_kab_min_max_active_unique` (`expedition_id`,`provinsi_id`,`kabupaten_kota_id`,`min_weight`,`max_weight`,`active_flag`),
  KEY `edf_provinsi_id_foreign` (`provinsi_id`),
  KEY `edf_kabupaten_kota_id_foreign` (`kabupaten_kota_id`),
  KEY `edf_exp_del_prov_kab_idx` (`expedition_id`,`deleted_at`,`provinsi_id`,`kabupaten_kota_id`),
  KEY `edf_del_prov_kab_id_idx` (`deleted_at`,`provinsi_id`,`kabupaten_kota_id`,`id`),
  KEY `edf_exp_del_minw_id_idx` (`expedition_id`,`deleted_at`,`min_weight`,`id`),
  CONSTRAINT `edf_expedition_id_foreign` FOREIGN KEY (`expedition_id`) REFERENCES `expeditions` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `edf_kabupaten_kota_id_foreign` FOREIGN KEY (`kabupaten_kota_id`) REFERENCES `kabupaten_kotas` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `edf_provinsi_id_foreign` FOREIGN KEY (`provinsi_id`) REFERENCES `provinsi` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `expeditions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `expeditions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_owner_id` bigint unsigned DEFAULT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `delivery_fee` decimal(18,2) NOT NULL DEFAULT '0.00',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `expeditions_owner_name_active_unique` (`company_owner_id`,`name`,`active_flag`),
  KEY `expeditions_owner_del_name_id_idx` (`company_owner_id`,`deleted_at`,`name`,`id`),
  KEY `expeditions_del_name_id_idx` (`deleted_at`,`name`,`id`),
  CONSTRAINT `expeditions_company_owner_id_foreign` FOREIGN KEY (`company_owner_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `expense_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `expense_categories` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned DEFAULT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `expense_categories_company_name_active_unique` (`company_id`,`name`,`active_flag`),
  KEY `expense_categories_name_index` (`name`),
  KEY `expense_categories_company_deleted_idx` (`company_id`,`deleted_at`),
  KEY `expense_categories_deleted_id_idx` (`deleted_at`,`id`),
  CONSTRAINT `expense_categories_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `expense_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `expense_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `expense_category_id` bigint unsigned NOT NULL,
  `expense_type_id` bigint unsigned NOT NULL,
  `company_id` bigint unsigned NOT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` decimal(18,2) NOT NULL,
  `purchased_on` date DEFAULT NULL,
  `closing_date` date DEFAULT NULL,
  `employee_id` bigint unsigned DEFAULT NULL,
  `detail` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `expense_items_expense_type_id_foreign` (`expense_type_id`),
  KEY `expense_items_company_id_foreign` (`company_id`),
  KEY `expense_items_cat_type_comp_idx` (`expense_category_id`,`expense_type_id`,`company_id`),
  KEY `expense_items_name_index` (`name`),
  KEY `expense_items_purchased_on_index` (`purchased_on`),
  KEY `expense_items_closing_date_index` (`closing_date`),
  KEY `expense_items_employee_id_index` (`employee_id`),
  KEY `expense_items_comp_del_purchased_idx` (`company_id`,`deleted_at`,`purchased_on`),
  KEY `expense_items_comp_del_cat_type_idx` (`company_id`,`deleted_at`,`expense_category_id`,`expense_type_id`),
  KEY `expense_items_deleted_id_idx` (`deleted_at`,`id`),
  CONSTRAINT `expense_items_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `expense_items_employee_id_foreign` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `expense_items_expense_category_id_foreign` FOREIGN KEY (`expense_category_id`) REFERENCES `expense_categories` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `expense_items_expense_type_id_foreign` FOREIGN KEY (`expense_type_id`) REFERENCES `expense_types` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `expense_types`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `expense_types` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `expense_category_id` bigint unsigned NOT NULL,
  `company_id` bigint unsigned DEFAULT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `expense_types_company_cat_name_active_unique` (`company_id`,`expense_category_id`,`name`,`active_flag`),
  KEY `expense_types_expense_category_id_index` (`expense_category_id`),
  KEY `expense_types_name_index` (`name`),
  KEY `expense_types_company_deleted_idx` (`company_id`,`deleted_at`),
  KEY `expense_types_comp_cat_del_idx` (`company_id`,`expense_category_id`,`deleted_at`),
  KEY `expense_types_deleted_id_idx` (`deleted_at`,`id`),
  CONSTRAINT `expense_types_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `expense_types_expense_category_id_foreign` FOREIGN KEY (`expense_category_id`) REFERENCES `expense_categories` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `holidays`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `holidays` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `holiday_date` date NOT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `year` smallint unsigned NOT NULL,
  `month` tinyint unsigned NOT NULL,
  `source` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'manual',
  `external_uid` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `holidays_date_active_unique` (`holiday_date`,`active_flag`),
  KEY `holidays_del_year_month_date_id_idx` (`deleted_at`,`year`,`month`,`holiday_date`,`id`),
  KEY `holidays_del_date_id_idx` (`deleted_at`,`holiday_date`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `ingredients`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `ingredients` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_owner_id` bigint unsigned DEFAULT NULL,
  `default_package_id` bigint unsigned NOT NULL,
  `item_id` bigint unsigned NOT NULL,
  `price` decimal(18,2) NOT NULL DEFAULT '0.00',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ingredients_pkg_item_active_unique` (`default_package_id`,`item_id`,`active_flag`),
  KEY `ingredients_item_id_foreign` (`item_id`),
  KEY `ingredients_del_pkg_id_idx` (`deleted_at`,`default_package_id`,`id`),
  KEY `ingredients_del_item_id_idx` (`deleted_at`,`item_id`,`id`),
  KEY `ingredients_owner_del_pkg_id_idx` (`company_owner_id`,`deleted_at`,`default_package_id`,`id`),
  CONSTRAINT `ingredients_company_owner_id_foreign` FOREIGN KEY (`company_owner_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `ingredients_default_package_id_foreign` FOREIGN KEY (`default_package_id`) REFERENCES `default_packages` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `ingredients_item_id_foreign` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `item_packet`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `item_packet` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_owner_id` bigint unsigned DEFAULT NULL,
  `company_id` bigint unsigned DEFAULT NULL,
  `packet_vendor_id` bigint unsigned DEFAULT NULL,
  `packet_id` bigint unsigned NOT NULL,
  `item_id` bigint unsigned NOT NULL,
  `quantity` int unsigned NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ip_owner_comp_pkt_item_active_unique` (`company_owner_id`,`company_id`,`packet_id`,`item_id`,`active_flag`),
  UNIQUE KEY `ip_owner_vend_pkt_item_active_unique` (`company_owner_id`,`packet_vendor_id`,`packet_id`,`item_id`,`active_flag`),
  KEY `item_packet_item_id_foreign` (`item_id`),
  KEY `item_packet_del_packet_id_idx` (`deleted_at`,`packet_id`,`id`),
  KEY `item_packet_del_item_id_idx` (`deleted_at`,`item_id`,`id`),
  KEY `item_packet_packet_id_foreign` (`packet_id`),
  KEY `item_packet_comp_del_packet_id_idx` (`company_id`,`deleted_at`,`packet_id`,`id`),
  KEY `item_packet_comp_del_item_id_idx` (`company_id`,`deleted_at`,`item_id`,`id`),
  KEY `item_packet_vendor_del_packet_id_idx` (`packet_vendor_id`,`deleted_at`,`packet_id`,`id`),
  KEY `item_packet_vendor_del_item_id_idx` (`packet_vendor_id`,`deleted_at`,`item_id`,`id`),
  KEY `item_packet_owner_del_pkt_id_idx` (`company_owner_id`,`deleted_at`,`packet_id`,`id`),
  KEY `item_packet_owner_del_item_id_idx` (`company_owner_id`,`deleted_at`,`item_id`,`id`),
  CONSTRAINT `item_packet_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `item_packet_company_owner_id_foreign` FOREIGN KEY (`company_owner_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `item_packet_item_id_foreign` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `item_packet_packet_id_foreign` FOREIGN KEY (`packet_id`) REFERENCES `packets` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `item_packet_packet_vendor_id_foreign` FOREIGN KEY (`packet_vendor_id`) REFERENCES `packet_vendors` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_owner_id` bigint unsigned DEFAULT NULL,
  `company_id` bigint unsigned DEFAULT NULL,
  `packet_vendor_id` bigint unsigned DEFAULT NULL,
  `code` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Bahan',
  `weight` decimal(10,2) NOT NULL DEFAULT '0.00',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `items_owner_comp_name_active_unique` (`company_owner_id`,`company_id`,`name`,`active_flag`),
  UNIQUE KEY `items_owner_comp_code_active_unique` (`company_owner_id`,`company_id`,`code`,`active_flag`),
  UNIQUE KEY `items_owner_vend_name_active_unique` (`company_owner_id`,`packet_vendor_id`,`name`,`active_flag`),
  UNIQUE KEY `items_owner_vend_code_active_unique` (`company_owner_id`,`packet_vendor_id`,`code`,`active_flag`),
  KEY `items_name_index` (`name`),
  KEY `items_del_name_id_idx` (`deleted_at`,`name`,`id`),
  KEY `items_comp_del_name_id_idx` (`company_id`,`deleted_at`,`name`,`id`),
  KEY `items_comp_del_type_idx` (`company_id`,`deleted_at`,`type`),
  KEY `items_comp_del_code_id_idx` (`company_id`,`deleted_at`,`code`,`id`),
  KEY `items_del_code_id_idx` (`deleted_at`,`code`,`id`),
  KEY `items_vendor_del_name_id_idx` (`packet_vendor_id`,`deleted_at`,`name`,`id`),
  KEY `items_vendor_del_code_id_idx` (`packet_vendor_id`,`deleted_at`,`code`,`id`),
  KEY `items_vendor_del_type_idx` (`packet_vendor_id`,`deleted_at`,`type`),
  KEY `items_owner_del_name_id_idx` (`company_owner_id`,`deleted_at`,`name`,`id`),
  KEY `items_owner_del_type_idx` (`company_owner_id`,`deleted_at`,`type`),
  CONSTRAINT `items_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `items_company_owner_id_foreign` FOREIGN KEY (`company_owner_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `items_packet_vendor_id_foreign` FOREIGN KEY (`packet_vendor_id`) REFERENCES `packet_vendors` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `kabupaten_kotas`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `kabupaten_kotas` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `provinsi_id` bigint unsigned NOT NULL,
  `code` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `shorthand` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sum_population` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `kabupaten_kotas_code_active_unique` (`code`,`active_flag`),
  KEY `kabupaten_kotas_prov_del_name_id_idx` (`provinsi_id`,`deleted_at`,`name`,`id`),
  KEY `kabupaten_kotas_del_name_id_idx` (`deleted_at`,`name`,`id`),
  CONSTRAINT `kabupaten_kotas_provinsi_id_foreign` FOREIGN KEY (`provinsi_id`) REFERENCES `provinsi` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `kecamatans`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `kecamatans` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `kabupaten_kota_id` bigint unsigned NOT NULL,
  `code` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `shorthand` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sum_population` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `kecamatans_code_active_unique` (`code`,`active_flag`),
  KEY `kecamatans_kab_del_name_id_idx` (`kabupaten_kota_id`,`deleted_at`,`name`,`id`),
  KEY `kecamatans_del_name_id_idx` (`deleted_at`,`name`,`id`),
  CONSTRAINT `kecamatans_kabupaten_kota_id_foreign` FOREIGN KEY (`kabupaten_kota_id`) REFERENCES `kabupaten_kotas` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `kelurahans`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `kelurahans` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `kecamatan_id` bigint unsigned NOT NULL,
  `code` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `shorthand` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sum_population` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `kelurahans_code_active_unique` (`code`,`active_flag`),
  KEY `kelurahans_kec_del_name_id_idx` (`kecamatan_id`,`deleted_at`,`name`,`id`),
  KEY `kelurahans_del_name_id_idx` (`deleted_at`,`name`,`id`),
  CONSTRAINT `kelurahans_kecamatan_id_foreign` FOREIGN KEY (`kecamatan_id`) REFERENCES `kecamatans` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `lab_samples`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `lab_samples` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `batch_code` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `product_name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` varchar(80) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `ph_level` decimal(4,2) NOT NULL,
  `moisture_percent` decimal(5,2) NOT NULL,
  `status` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `lab_samples_batch_code_active_unique` (`batch_code`,`active_flag`),
  KEY `lab_samples_category_index` (`category`),
  KEY `lab_samples_status_index` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `migrations` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `migration` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `batch` int NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `mitras`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `mitras` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_owner_id` bigint unsigned NOT NULL,
  `payment_packet_id` bigint unsigned NOT NULL,
  `default_package_id` bigint unsigned NOT NULL,
  `payment_packet_invoice_id` bigint unsigned DEFAULT NULL,
  `payment_packet_contract_id` bigint unsigned DEFAULT NULL,
  `mitra_code` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `payment_type` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_reorder` tinyint(1) NOT NULL DEFAULT '0',
  `nik` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `jenis_kelamin` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone_number` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `wa_number` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `send_address` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `provinsi_id` bigint unsigned NOT NULL,
  `kabupaten_kota_id` bigint unsigned NOT NULL,
  `kecamatan_id` bigint unsigned NOT NULL,
  `kelurahan_id` bigint unsigned NOT NULL,
  `latitude_longitude` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `paid_at` timestamp NULL DEFAULT NULL,
  `contract_signed_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `mitras_packet_active_unique` (`payment_packet_id`,`active_flag`),
  UNIQUE KEY `mitras_code_active_unique` (`mitra_code`,`active_flag`),
  KEY `mitras_default_package_id_foreign` (`default_package_id`),
  KEY `mitras_payment_packet_invoice_id_foreign` (`payment_packet_invoice_id`),
  KEY `mitras_payment_packet_contract_id_foreign` (`payment_packet_contract_id`),
  KEY `mitras_provinsi_id_foreign` (`provinsi_id`),
  KEY `mitras_kabupaten_kota_id_foreign` (`kabupaten_kota_id`),
  KEY `mitras_kecamatan_id_foreign` (`kecamatan_id`),
  KEY `mitras_kelurahan_id_foreign` (`kelurahan_id`),
  KEY `mitras_owner_del_id_idx` (`company_owner_id`,`deleted_at`,`id`),
  KEY `mitras_owner_del_nik_idx` (`company_owner_id`,`deleted_at`,`nik`),
  KEY `mitras_owner_del_type_id_idx` (`company_owner_id`,`deleted_at`,`payment_type`,`id`),
  KEY `mitras_del_created_id_idx` (`deleted_at`,`created_at`,`id`),
  KEY `mitras_del_name_id_idx` (`deleted_at`,`name`,`id`),
  CONSTRAINT `mitras_company_owner_id_foreign` FOREIGN KEY (`company_owner_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `mitras_default_package_id_foreign` FOREIGN KEY (`default_package_id`) REFERENCES `default_packages` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `mitras_kabupaten_kota_id_foreign` FOREIGN KEY (`kabupaten_kota_id`) REFERENCES `kabupaten_kotas` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `mitras_kecamatan_id_foreign` FOREIGN KEY (`kecamatan_id`) REFERENCES `kecamatans` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `mitras_kelurahan_id_foreign` FOREIGN KEY (`kelurahan_id`) REFERENCES `kelurahans` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `mitras_payment_packet_contract_id_foreign` FOREIGN KEY (`payment_packet_contract_id`) REFERENCES `payment_packet_contracts` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `mitras_payment_packet_id_foreign` FOREIGN KEY (`payment_packet_id`) REFERENCES `payment_packets` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `mitras_payment_packet_invoice_id_foreign` FOREIGN KEY (`payment_packet_invoice_id`) REFERENCES `payment_packet_invoices` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `mitras_provinsi_id_foreign` FOREIGN KEY (`provinsi_id`) REFERENCES `provinsi` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `model_has_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `model_has_permissions` (
  `permission_id` bigint unsigned NOT NULL,
  `model_type` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `model_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`permission_id`,`model_id`,`model_type`),
  KEY `model_has_permissions_model_id_model_type_index` (`model_id`,`model_type`),
  CONSTRAINT `model_has_permissions_permission_id_foreign` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `model_has_roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `model_has_roles` (
  `role_id` bigint unsigned NOT NULL,
  `model_type` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `model_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`role_id`,`model_id`,`model_type`),
  KEY `model_has_roles_model_id_model_type_index` (`model_id`,`model_type`),
  CONSTRAINT `model_has_roles_role_id_foreign` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `outlets`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `outlets` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `brand_id` bigint unsigned DEFAULT NULL,
  `code` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `address` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `area` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `city_id` bigint unsigned DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `outlets_name_active_unique` (`name`,`active_flag`),
  UNIQUE KEY `outlets_code_active_unique` (`code`,`active_flag`),
  KEY `outlets_comp_del_name_id_idx` (`company_id`,`deleted_at`,`name`,`id`),
  KEY `outlets_del_name_id_idx` (`deleted_at`,`name`,`id`),
  KEY `outlets_city_id_index` (`city_id`),
  KEY `outlets_brand_id_index` (`brand_id`),
  CONSTRAINT `outlets_brand_id_foreign` FOREIGN KEY (`brand_id`) REFERENCES `brands` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `outlets_city_id_foreign` FOREIGN KEY (`city_id`) REFERENCES `kabupaten_kotas` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `outlets_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `packet_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `packet_categories` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_owner_id` bigint unsigned DEFAULT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `packet_categories_owner_name_active_unique` (`company_owner_id`,`name`,`active_flag`),
  KEY `packet_categories_del_name_id_idx` (`deleted_at`,`name`,`id`),
  KEY `packet_categories_owner_del_name_id_idx` (`company_owner_id`,`deleted_at`,`name`,`id`),
  CONSTRAINT `packet_categories_company_owner_id_foreign` FOREIGN KEY (`company_owner_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `packet_vendors`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `packet_vendors` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_owner_id` bigint unsigned DEFAULT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Bahan',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `packet_vendors_owner_name_active_unique` (`company_owner_id`,`name`,`active_flag`),
  KEY `packet_vendors_del_name_id_idx` (`deleted_at`,`name`,`id`),
  KEY `packet_vendors_del_type_name_id_idx` (`deleted_at`,`type`,`name`,`id`),
  KEY `packet_vendors_owner_del_name_id_idx` (`company_owner_id`,`deleted_at`,`name`,`id`),
  KEY `packet_vendors_owner_del_type_name_id_idx` (`company_owner_id`,`deleted_at`,`type`,`name`,`id`),
  CONSTRAINT `packet_vendors_company_owner_id_foreign` FOREIGN KEY (`company_owner_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `packets`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `packets` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_owner_id` bigint unsigned DEFAULT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `packets_owner_name_active_unique` (`company_owner_id`,`name`,`active_flag`),
  KEY `packets_name_index` (`name`),
  KEY `packets_del_name_id_idx` (`deleted_at`,`name`,`id`),
  KEY `packets_owner_del_name_id_idx` (`company_owner_id`,`deleted_at`,`name`,`id`),
  CONSTRAINT `packets_company_owner_id_foreign` FOREIGN KEY (`company_owner_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `payment_packet_contract_documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `payment_packet_contract_documents` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `payment_packet_contract_id` bigint unsigned NOT NULL,
  `document_type` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `file_url` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ppcd_contract_type_active_unique` (`payment_packet_contract_id`,`document_type`,`active_flag`),
  KEY `ppcd_contract_del_id_idx` (`payment_packet_contract_id`,`deleted_at`,`id`),
  KEY `ppcd_del_type_id_idx` (`deleted_at`,`document_type`,`id`),
  CONSTRAINT `ppcd_contract_id_foreign` FOREIGN KEY (`payment_packet_contract_id`) REFERENCES `payment_packet_contracts` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `payment_packet_contracts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `payment_packet_contracts` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `payment_packet_id` bigint unsigned NOT NULL,
  `contract_code` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `payment_packet_contract_document_id` bigint unsigned DEFAULT NULL,
  `is_signed` tinyint(1) NOT NULL DEFAULT '0',
  `signed_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ppc_packet_active_unique` (`payment_packet_id`,`active_flag`),
  UNIQUE KEY `ppc_contract_code_active_unique` (`contract_code`,`active_flag`),
  KEY `ppc_packet_del_id_idx` (`payment_packet_id`,`deleted_at`,`id`),
  KEY `ppc_del_id_idx` (`deleted_at`,`id`),
  KEY `ppc_primary_document_id_foreign` (`payment_packet_contract_document_id`),
  KEY `ppc_del_code_id_idx` (`deleted_at`,`contract_code`,`id`),
  CONSTRAINT `ppc_payment_packet_id_foreign` FOREIGN KEY (`payment_packet_id`) REFERENCES `payment_packets` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `ppc_primary_document_id_foreign` FOREIGN KEY (`payment_packet_contract_document_id`) REFERENCES `payment_packet_contract_documents` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `payment_packet_invoices`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `payment_packet_invoices` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_id` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `company_owner_id` bigint unsigned NOT NULL,
  `payment_packet_id` bigint unsigned NOT NULL,
  `default_package_id` bigint unsigned NOT NULL,
  `default_package_name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `default_package_price` decimal(18,2) NOT NULL DEFAULT '0.00',
  `additional_items_total` decimal(18,2) NOT NULL DEFAULT '0.00',
  `expedition_delivery_fee` decimal(18,2) NOT NULL DEFAULT '0.00',
  `payment_status` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `gross_amount` decimal(18,2) NOT NULL DEFAULT '0.00',
  `bank` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `va_number` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `expires_at` timestamp NULL DEFAULT NULL,
  `paid_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ppi_owner_order_active_unique` (`company_owner_id`,`order_id`,`active_flag`),
  KEY `payment_packet_invoices_payment_packet_id_foreign` (`payment_packet_id`),
  KEY `payment_packet_invoices_default_package_id_foreign` (`default_package_id`),
  KEY `ppinv_owner_del_status_id_idx` (`company_owner_id`,`deleted_at`,`payment_status`,`id`),
  KEY `ppinv_owner_del_packet_id_idx` (`company_owner_id`,`deleted_at`,`payment_packet_id`,`id`),
  KEY `ppinv_del_created_id_idx` (`deleted_at`,`created_at`,`id`),
  CONSTRAINT `payment_packet_invoices_company_owner_id_foreign` FOREIGN KEY (`company_owner_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payment_packet_invoices_default_package_id_foreign` FOREIGN KEY (`default_package_id`) REFERENCES `default_packages` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payment_packet_invoices_payment_packet_id_foreign` FOREIGN KEY (`payment_packet_id`) REFERENCES `payment_packets` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `payment_packet_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `payment_packet_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `payment_packet_id` bigint unsigned NOT NULL,
  `item_id` bigint unsigned NOT NULL,
  `is_addition` tinyint(1) NOT NULL DEFAULT '0',
  `quantity` int unsigned NOT NULL DEFAULT '1',
  `price` decimal(18,2) NOT NULL DEFAULT '0.00',
  `total` decimal(18,2) NOT NULL DEFAULT '0.00',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ppi_packet_item_active_unique` (`payment_packet_id`,`item_id`,`is_addition`,`active_flag`),
  KEY `ppi_packet_del_id_idx` (`payment_packet_id`,`deleted_at`,`id`),
  KEY `ppi_item_del_id_idx` (`item_id`,`deleted_at`,`id`),
  KEY `ppi_packet_add_del_idx` (`payment_packet_id`,`is_addition`,`deleted_at`),
  CONSTRAINT `payment_packet_items_item_id_foreign` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payment_packet_items_payment_packet_id_foreign` FOREIGN KEY (`payment_packet_id`) REFERENCES `payment_packets` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `payment_packets`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `payment_packets` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_owner_id` bigint unsigned NOT NULL,
  `default_package_id` bigint unsigned NOT NULL,
  `expedition_id` bigint unsigned DEFAULT NULL,
  `payment_type` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_reorder` tinyint(1) NOT NULL DEFAULT '0',
  `nik` varchar(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `jenis_kelamin` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone_number` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `wa_number` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `send_address` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `outlet_address` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `provinsi_id` bigint unsigned NOT NULL,
  `kabupaten_kota_id` bigint unsigned NOT NULL,
  `kecamatan_id` bigint unsigned NOT NULL,
  `kelurahan_id` bigint unsigned NOT NULL,
  `latitude_longitude` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  KEY `payment_packets_default_package_id_foreign` (`default_package_id`),
  KEY `payment_packets_expedition_id_foreign` (`expedition_id`),
  KEY `payment_packets_provinsi_id_foreign` (`provinsi_id`),
  KEY `payment_packets_kabupaten_kota_id_foreign` (`kabupaten_kota_id`),
  KEY `payment_packets_kecamatan_id_foreign` (`kecamatan_id`),
  KEY `payment_packets_kelurahan_id_foreign` (`kelurahan_id`),
  KEY `pp_owner_del_id_idx` (`company_owner_id`,`deleted_at`,`id`),
  KEY `pp_owner_del_type_id_idx` (`company_owner_id`,`deleted_at`,`payment_type`,`id`),
  KEY `pp_owner_del_nik_idx` (`company_owner_id`,`deleted_at`,`nik`),
  KEY `pp_del_created_id_idx` (`deleted_at`,`created_at`,`id`),
  KEY `pp_owner_del_email_idx` (`company_owner_id`,`deleted_at`,`email`),
  CONSTRAINT `payment_packets_company_owner_id_foreign` FOREIGN KEY (`company_owner_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payment_packets_default_package_id_foreign` FOREIGN KEY (`default_package_id`) REFERENCES `default_packages` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payment_packets_expedition_id_foreign` FOREIGN KEY (`expedition_id`) REFERENCES `expeditions` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payment_packets_kabupaten_kota_id_foreign` FOREIGN KEY (`kabupaten_kota_id`) REFERENCES `kabupaten_kotas` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payment_packets_kecamatan_id_foreign` FOREIGN KEY (`kecamatan_id`) REFERENCES `kecamatans` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payment_packets_kelurahan_id_foreign` FOREIGN KEY (`kelurahan_id`) REFERENCES `kelurahans` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payment_packets_provinsi_id_foreign` FOREIGN KEY (`provinsi_id`) REFERENCES `provinsi` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `payroll_grades`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `payroll_grades` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `grade` tinyint unsigned NOT NULL,
  `sub_grade` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `level_label` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `base_salary` decimal(18,2) NOT NULL,
  `position_allowance` decimal(18,2) NOT NULL DEFAULT '0.00',
  `total_gross` decimal(18,2) NOT NULL,
  `bpjs_kesehatan_company` decimal(18,2) NOT NULL,
  `bpjs_kesehatan_employee` decimal(18,2) NOT NULL,
  `bpjs_ketenagakerjaan_company` decimal(18,2) NOT NULL,
  `bpjs_ketenagakerjaan_employee` decimal(18,2) NOT NULL,
  `net_employee_received` decimal(18,2) NOT NULL,
  `total_company_cost` decimal(18,2) NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `payroll_grades_grade_sub_active_unique` (`grade`,`sub_grade`,`active_flag`),
  KEY `payroll_grades_del_grade_sub_idx` (`deleted_at`,`grade`,`sub_grade`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `payroll_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `payroll_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `payroll_run_id` bigint unsigned NOT NULL,
  `employee_id` bigint unsigned NOT NULL,
  `employee_position_id` bigint unsigned DEFAULT NULL,
  `payroll_group` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'office',
  `attendance_days` smallint unsigned NOT NULL DEFAULT '0',
  `bank_account_number` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `base_salary` decimal(18,2) NOT NULL DEFAULT '0.00',
  `bpjs_kesehatan` decimal(18,2) NOT NULL DEFAULT '0.00',
  `bpjs_ketenagakerjaan` decimal(18,2) NOT NULL DEFAULT '0.00',
  `bonus` decimal(18,2) NOT NULL DEFAULT '0.00',
  `overtime` decimal(18,2) NOT NULL DEFAULT '0.00',
  `deduction` decimal(18,2) NOT NULL DEFAULT '0.00',
  `thr` decimal(18,2) NOT NULL DEFAULT '0.00',
  `pph21` decimal(18,2) NOT NULL DEFAULT '0.00',
  `total_net` decimal(18,2) NOT NULL DEFAULT '0.00',
  `status` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
  `notes` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `finalized_by` bigint unsigned DEFAULT NULL,
  `finalized_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `payroll_items_comp_run_emp_active_unique` (`company_id`,`payroll_run_id`,`employee_id`,`active_flag`),
  KEY `payroll_items_employee_id_foreign` (`employee_id`),
  KEY `payroll_items_comp_del_run_id_idx` (`company_id`,`deleted_at`,`payroll_run_id`,`id`),
  KEY `payroll_items_employee_position_id_foreign` (`employee_position_id`),
  KEY `payroll_items_run_del_group_id_idx` (`payroll_run_id`,`deleted_at`,`payroll_group`,`id`),
  KEY `payroll_items_comp_del_emp_idx` (`company_id`,`deleted_at`,`employee_id`),
  KEY `payroll_items_deleted_id_idx` (`deleted_at`,`id`),
  KEY `payroll_items_finalized_by_foreign` (`finalized_by`),
  KEY `payroll_items_run_del_status_idx` (`payroll_run_id`,`deleted_at`,`status`),
  CONSTRAINT `payroll_items_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payroll_items_employee_id_foreign` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payroll_items_employee_position_id_foreign` FOREIGN KEY (`employee_position_id`) REFERENCES `employee_positions` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payroll_items_finalized_by_foreign` FOREIGN KEY (`finalized_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payroll_items_payroll_run_id_foreign` FOREIGN KEY (`payroll_run_id`) REFERENCES `payroll_runs` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `payroll_runs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `payroll_runs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `code` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `period_date` date NOT NULL,
  `status` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
  `total_base_salary` decimal(18,2) NOT NULL DEFAULT '0.00',
  `total_bpjs_kesehatan` decimal(18,2) NOT NULL DEFAULT '0.00',
  `total_bpjs_ketenagakerjaan` decimal(18,2) NOT NULL DEFAULT '0.00',
  `total_bonus` decimal(18,2) NOT NULL DEFAULT '0.00',
  `total_overtime` decimal(18,2) NOT NULL DEFAULT '0.00',
  `total_deduction` decimal(18,2) NOT NULL DEFAULT '0.00',
  `total_thr` decimal(18,2) NOT NULL DEFAULT '0.00',
  `total_pph21` decimal(18,2) NOT NULL DEFAULT '0.00',
  `total_net` decimal(18,2) NOT NULL DEFAULT '0.00',
  `notes` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `approved_by` bigint unsigned DEFAULT NULL,
  `approved_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `payroll_runs_company_period_active_unique` (`company_id`,`period_date`,`active_flag`),
  UNIQUE KEY `payroll_runs_company_code_active_unique` (`company_id`,`code`,`active_flag`),
  UNIQUE KEY `payroll_runs_company_name_active_unique` (`company_id`,`name`,`active_flag`),
  KEY `payroll_runs_approved_by_foreign` (`approved_by`),
  KEY `payroll_runs_comp_del_period_id_idx` (`company_id`,`deleted_at`,`period_date`,`id`),
  KEY `payroll_runs_del_period_id_idx` (`deleted_at`,`period_date`,`id`),
  KEY `payroll_runs_comp_del_status_idx` (`company_id`,`deleted_at`,`status`),
  CONSTRAINT `payroll_runs_approved_by_foreign` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payroll_runs_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `permissions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `guard_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `permissions_name_guard_name_unique` (`name`,`guard_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `personal_access_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `personal_access_tokens` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `tokenable_type` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `tokenable_id` bigint unsigned NOT NULL,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `token` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `abilities` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `last_used_at` timestamp NULL DEFAULT NULL,
  `expires_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `personal_access_tokens_token_unique` (`token`),
  KEY `personal_access_tokens_tokenable_type_tokenable_id_index` (`tokenable_type`,`tokenable_id`),
  KEY `personal_access_tokens_expires_at_index` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `pos_attendance_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `pos_attendance_logs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `employee_id` bigint unsigned NOT NULL,
  `pos_attendance_log_id` bigint unsigned NOT NULL,
  `pos_outlet_erp_id` bigint unsigned DEFAULT NULL,
  `attendance_date` date NOT NULL,
  `checked_in_at` timestamp NOT NULL,
  `checked_out_at` timestamp NULL DEFAULT NULL,
  `verification_status` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'menunggu',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `pos_attendance_logs_pos_id_unique` (`pos_attendance_log_id`),
  KEY `pos_attendance_logs_employee_id_foreign` (`employee_id`),
  KEY `pos_attendance_logs_comp_emp_date_idx` (`company_id`,`employee_id`,`attendance_date`),
  CONSTRAINT `pos_attendance_logs_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `pos_attendance_logs_employee_id_foreign` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `provinsi`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `provinsi` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `shorthand` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `island_group` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sum_population` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `provinsi_code_active_unique` (`code`,`active_flag`),
  KEY `provinsi_del_name_id_idx` (`deleted_at`,`name`,`id`),
  KEY `provinsi_del_code_id_idx` (`deleted_at`,`code`,`id`),
  KEY `provinsi_del_island_name_id_idx` (`deleted_at`,`island_group`,`name`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `role_has_companies`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `role_has_companies` (
  `role_id` bigint unsigned NOT NULL,
  `company_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`role_id`,`company_id`),
  KEY `role_has_companies_company_id_idx` (`company_id`),
  CONSTRAINT `role_has_companies_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `role_has_companies_role_id_foreign` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `role_has_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `role_has_permissions` (
  `permission_id` bigint unsigned NOT NULL,
  `role_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`permission_id`,`role_id`),
  KEY `role_has_permissions_role_id_foreign` (`role_id`),
  CONSTRAINT `role_has_permissions_permission_id_foreign` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `role_has_permissions_role_id_foreign` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `roles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `guard_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `roles_name_guard_name_unique` (`name`,`guard_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `tax_statuses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `tax_statuses` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `tax_statuses_code_active_unique` (`code`,`active_flag`),
  UNIQUE KEY `tax_statuses_name_active_unique` (`name`,`active_flag`),
  KEY `tax_statuses_name_index` (`name`),
  KEY `tax_statuses_del_code_id_idx` (`deleted_at`,`code`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `username` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email_verified_at` timestamp NULL DEFAULT NULL,
  `password` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `remember_token` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_username_unique` (`username`),
  UNIQUE KEY `users_email_unique` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `whatsapp_messages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `whatsapp_messages` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned DEFAULT NULL,
  `wamid` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `direction` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `message_type` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'queued',
  `phone_number_id` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `recipient_phone` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `sender_phone` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `contact_name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `template_name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `template_language` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `body_text` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `media_url` varchar(2048) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `media_id` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `context_type` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `context_id` bigint unsigned DEFAULT NULL,
  `payload` json DEFAULT NULL,
  `response_payload` json DEFAULT NULL,
  `error_code` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `error_message` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sent_at` timestamp NULL DEFAULT NULL,
  `delivered_at` timestamp NULL DEFAULT NULL,
  `read_at` timestamp NULL DEFAULT NULL,
  `failed_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `active_flag` tinyint unsigned GENERATED ALWAYS AS ((case when (`deleted_at` is null) then 1 else NULL end)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `wa_messages_wamid_active_unique` (`wamid`,`active_flag`),
  KEY `wa_msg_comp_del_dir_id_idx` (`company_id`,`deleted_at`,`direction`,`id`),
  KEY `wa_msg_comp_del_status_id_idx` (`company_id`,`deleted_at`,`status`,`id`),
  KEY `wa_msg_del_recipient_id_idx` (`deleted_at`,`recipient_phone`,`id`),
  KEY `wa_msg_del_created_id_idx` (`deleted_at`,`created_at`,`id`),
  CONSTRAINT `whatsapp_messages_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*M!100616 SET NOTE_VERBOSITY=@OLD_NOTE_VERBOSITY */;

/*M!999999\- enable the sandbox mode */ 
SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (5,'0001_01_01_000000_create_users_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (6,'0001_01_01_000001_create_cache_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (7,'2026_01_01_000002_create_lab_samples_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (8,'2026_01_01_000003_create_companies_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (9,'2026_01_01_000004_create_capital_companies_table',2);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (10,'2026_01_01_000005_move_stakeholder_name_to_capital_companies_table',3);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (11,'2026_01_01_000006_add_series_to_companies_table',4);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (12,'2026_11_19_022819_create_expense_categories_table',5);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (13,'2026_11_19_044225_create_expense_types_table',5);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (14,'2026_11_19_051751_create_expense_items_table',6);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (15,'2026_11_19_080000_add_company_id_to_expense_categories_and_types_tables',7);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (16,'2026_11_19_090000_add_details_and_dates_to_expense_items_table',8);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (17,'2026_11_19_100000_add_soft_deletes_to_lab_samples_table',9);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (18,'2026_11_20_000001_create_personal_access_tokens_table',10);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (19,'2026_11_20_100000_create_company_assets_table',11);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (20,'2026_11_20_110000_create_employee_positions_table',12);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (21,'2026_11_20_120000_create_employees_table',12);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (22,'2026_11_20_130000_create_employment_statuses_table',13);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (23,'2026_11_20_140000_add_employment_status_id_to_employees_table',13);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (24,'2026_11_20_150000_create_payroll_grades_table',14);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (25,'2026_11_20_160000_add_payroll_grade_id_to_employees_table',14);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (26,'2026_11_20_170000_create_tax_statuses_table',15);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (27,'2026_11_20_180000_add_tax_status_id_to_employees_table',15);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (28,'2026_11_20_190000_add_profile_fields_to_employees_table',16);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (29,'2026_11_20_200000_create_employee_documents_table',16);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (30,'2026_11_21_000001_make_code_nullable_on_employee_positions_table',17);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (31,'2026_11_21_000002_make_code_nullable_on_employment_statuses_table',18);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (32,'2026_11_21_000003_make_code_nullable_on_tax_statuses_table',19);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (34,'2026_11_21_120000_database_wide_cleanup',20);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (35,'2026_11_21_130000_create_employee_shifts_table',21);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (36,'2026_11_21_140000_create_employee_attendances_table',22);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (37,'2026_11_21_150000_create_employee_shift_assignments_table',23);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (38,'2026_11_21_160000_add_employee_attendance_code_to_employees_table',24);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (39,'2026_11_21_170000_cfo_indexes_and_fk_hardening',25);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (40,'2026_11_21_180000_cho_query_indexes',26);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (41,'2026_11_21_170000_enforce_cfo_and_lab_active_uniqueness',27);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (42,'2026_11_21_173000_enforce_cho_name_active_uniqueness',28);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (43,'2026_11_23_100000_create_payroll_runs_table',29);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (44,'2026_11_23_100100_create_payroll_items_table',29);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (45,'2026_11_23_110000_update_payroll_items_table_for_spec',30);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (46,'2026_11_23_120000_add_finalization_fields_to_payroll_items_table',31);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (47,'2026_11_23_130000_make_cho_master_tables_company_agnostic',32);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (48,'2026_11_24_100000_create_items_table',33);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (49,'2026_11_24_110000_create_packets_table',34);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (50,'2026_11_24_120000_create_item_packet_table',35);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (51,'2026_11_24_130000_scope_items_and_item_packet_to_company',36);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (52,'2026_11_24_140000_add_code_to_items_table',37);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (53,'2026_11_24_150000_create_packet_names_table',38);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (54,'2026_11_24_160000_create_packet_vendors_table',39);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (55,'2026_11_24_170000_create_packet_categories_table',40);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (56,'2026_11_24_180000_create_default_packages_table',41);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (57,'2026_11_24_190000_create_ingredients_table',42);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (58,'2026_11_25_100000_add_type_to_companies_table',43);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (59,'2026_11_26_100000_add_type_to_packet_vendors_table',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (60,'2026_11_26_110000_add_packet_vendor_ownership_to_items_and_item_packet',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (61,'2026_11_26_120000_update_default_packages_for_wizard_and_exclusive_owner',45);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (62,'2026_11_28_120000_add_company_owner_id_to_cpo_tables',46);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (63,'2026_11_30_100000_create_provinsi_table',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (64,'2026_11_30_100100_create_kabupaten_kotas_table',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (65,'2026_11_30_100200_create_kecamatans_table',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (66,'2026_11_30_100300_create_kelurahans_table',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (67,'2026_11_30_110000_add_sum_population_to_wilayah_tables',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (68,'2026_11_30_120000_create_expeditions_table',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (69,'2026_11_30_130000_create_payment_packets_table',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (70,'2026_11_30_140000_create_payment_packet_items_table',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (71,'2026_11_30_150000_create_payment_packet_invoices_table',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (72,'2026_11_30_160000_create_payment_packet_contracts_table',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (73,'2026_11_30_170000_create_payment_packet_contract_documents_table',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (74,'2026_11_30_170100_add_primary_document_fk_to_payment_packet_contracts_table',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (75,'2026_12_01_100000_consolidate_packet_names_into_packets',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (76,'2026_12_01_120000_add_wizard_fields_to_cmo_payment_packet_tables',48);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (77,'2026_12_02_100000_create_whatsapp_messages_table',49);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (78,'2026_12_03_100000_add_is_full_attendance_to_employees_table',49);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (79,'2026_12_03_120000_create_holidays_table',49);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (80,'2026_12_03_130000_add_schedule_columns_to_employee_shifts_table',49);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (81,'2026_12_04_023245_create_permission_tables',50);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (82,'2026_12_04_030000_add_user_id_to_employees_table',50);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (83,'2026_12_07_100000_add_weight_to_default_packages_table',51);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (84,'2026_12_07_110000_create_expedition_delivery_fees_table',51);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (85,'2026_12_07_120000_add_contract_code_to_payment_packet_contracts_table',51);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (86,'2026_12_07_210000_ensure_default_rbac_roles_and_superadmin',52);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (87,'2026_12_08_100000_create_employee_teams_and_assignments_tables',53);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (88,'2026_12_08_100500_ensure_cho_tim_karyawan_permission',53);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (89,'2026_12_08_100000_make_wilayah_code_and_type_nullable',54);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (90,'2026_12_08_110000_add_shorthand_to_wilayah_tables',54);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (91,'2026_12_09_100000_add_island_group_to_provinsi_table',55);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (92,'2026_12_09_120000_create_competitors_and_competitor_places_tables',55);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (93,'2026_12_08_131500_add_is_reorder_to_payment_packets_table',56);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (94,'2026_12_12_100000_add_username_and_nullable_email_to_users_table',56);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (95,'2026_12_12_100100_add_user_id_to_capital_companies_table',56);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (96,'2026_12_12_100200_ensure_cho_scanner_absensi_permission',56);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (97,'2026_12_12_110000_create_role_has_companies_table',56);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (98,'2026_12_15_100000_add_weight_to_items_table',57);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (99,'2026_12_15_120000_create_mitras_table',57);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (100,'2026_12_15_140000_add_outlet_address_to_payment_packets_table',57);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (101,'2026_12_23_131500_add_bank_account_number_to_capital_companies_table',58);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (102,'2026_12_23_132000_add_bank_name_to_capital_companies_table',58);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (103,'2026_12_23_180000_create_company_bank_accounts_table',59);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (104,'2026_12_23_180100_create_capital_company_transfers_table',59);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (105,'2026_12_23_180200_ensure_cfo_master_rekening_perusahaan_permission',59);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (106,'2026_12_28_090000_create_outlets_table',60);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (107,'2026_12_28_090100_ensure_cfo_outlet_permission',60);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (108,'2026_12_30_100000_add_area_and_city_id_to_outlets_table',61);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (109,'2026_12_30_100100_add_employee_type_and_daily_payroll_to_employees_table',61);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (110,'2026_12_30_100200_create_pos_attendance_logs_table',61);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (111,'2026_12_31_100000_create_brands_table_and_add_brand_id_to_outlets_table',62);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (112,'2026_12_31_100100_ensure_cmo_master_brand_permission',62);
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
