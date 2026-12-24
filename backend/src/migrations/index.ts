import * as migration_20260910_000000_idempotency_scope_and_payment_events from './20260910_000000_idempotency_scope_and_payment_events';
import * as migration_20260813_103331_initial from './20260813_103331_initial';
import * as migration_20260813_140000_add_product_variants from './20260813_140000_add_product_variants';
import * as migration_20260813_220000_add_marketing_banner from './20260813_220000_add_marketing_banner';
import * as migration_20260814_224900_marketing_banners_array from './20260814_224900_marketing_banners_array';
import * as migration_20260817_150000_add_product_categories from './20260817_150000_add_product_categories';
import * as migration_20260818_120000_nav_item_appearance from './20260818_120000_nav_item_appearance';
import * as migration_20260818_180000_product_badges from './20260818_180000_product_badges';
import * as migration_20260818_190000_product_badge_priority from './20260818_190000_product_badge_priority';
import * as migration_20260819_100000_variant_pricing_mode from './20260819_100000_variant_pricing_mode';
import * as migration_20260819_140000_order_status_returned from './20260819_140000_order_status_returned';
import * as migration_20260819_180000_coupons_shipping from './20260819_180000_coupons_shipping';
import * as migration_20260819_220000_order_status_notifications from './20260819_220000_order_status_notifications';
import * as migration_20260819_230000_locked_documents_rels from './20260819_230000_locked_documents_rels';
import * as migration_20260820_090000_nav_opacity_mega_style from './20260820_090000_nav_opacity_mega_style';
import * as migration_20260820_140000_search_trigram from './20260820_140000_search_trigram';
import * as migration_20260820_170000_product_stock_state from './20260820_170000_product_stock_state';
import * as migration_20260821_090000_stock_notifications from './20260821_090000_stock_notifications';
import * as migration_20260821_150000_notification_attempts from './20260821_150000_notification_attempts';
import * as migration_20260822_090000_notification_recipient from './20260822_090000_notification_recipient';
import * as migration_20260822_190000_brand_logo from './20260822_190000_brand_logo';
import * as migration_20260823_090000_order_item_variant from './20260823_090000_order_item_variant';
import * as migration_20260823_100000_variant_pricing_backfill from './20260823_100000_variant_pricing_backfill';
import * as migration_20260823_120000_chrome_appearance from './20260823_120000_chrome_appearance';
import * as migration_20260826_100000_production_indexes from './20260826_100000_production_indexes';
import * as migration_20260826_110000_order_number_sequence from './20260826_110000_order_number_sequence';
import * as migration_20260826_120000_rate_limit_idempotency from './20260826_120000_rate_limit_idempotency';
import * as migration_20260826_140000_mobile_category_strip from './20260826_140000_mobile_category_strip';
import * as migration_20260826_150000_home_schema_drift from './20260826_150000_home_schema_drift';
import * as migration_20260829_090000_nav_strip_image_and_promo_modal from './20260829_090000_nav_strip_image_and_promo_modal';
import * as migration_20260829_120000_payment_settings_and_method_enum from './20260829_120000_payment_settings_and_method_enum';
import * as migration_20260904_000000_theme_badge_and_newsletter_logo from './20260904_000000_theme_badge_and_newsletter_logo';
import * as migration_20260904_010000_newsletter_cta_radius_particles from './20260904_010000_newsletter_cta_radius_particles';
import * as migration_20260823_140000_integrity_constraints from './20260823_140000_integrity_constraints';
import * as migration_20260916_120000_routine_offer from './20260916_120000_routine_offer';
import * as migration_20260916_150000_featured_promo_fields from './20260916_150000_featured_promo_fields';
import * as migration_20260916_190000_gift_offer from './20260916_190000_gift_offer';
import * as migration_20260917_010000_coffret_product from './20260917_010000_coffret_product';
import * as migration_20260917_020000_cta_banner_bg_image from './20260917_020000_cta_banner_bg_image';
import * as migration_20260923_100000_cta_tile_url from './20260923_100000_cta_tile_url';
import * as migration_20261003_100000_category_image from './20261003_100000_category_image';
import * as migration_20261003_110000_category_banner from './20261003_110000_category_banner';
import * as migration_20261003_120000_collection_cards_page from './20261003_120000_collection_cards_page';
import * as migration_20261013_100000_service_price_list from './20261013_100000_service_price_list';
import * as migration_20261013_110000_pages_posts_faqs from './20261013_110000_pages_posts_faqs';
import * as migration_20261016_100000_bookings from './20261016_100000_bookings';
import * as migration_20261016_120000_logo_footer_image from './20261016_120000_logo_footer_image';
import * as migration_20261223_160000_push_audience from './20261223_160000_push_audience';
import * as migration_20261223_170000_push_failure_tracking from './20261223_170000_push_failure_tracking';
import * as migration_20261224_100000_booking_customer_notifications from './20261224_100000_booking_customer_notifications';
import * as migration_20261224_130000_booking_reminder from './20261224_130000_booking_reminder';

export const migrations = [
  {
    up: migration_20260813_103331_initial.up,
    down: migration_20260813_103331_initial.down,
    name: '20260813_103331_initial'
  },
  {
    up: migration_20260813_140000_add_product_variants.up,
    down: migration_20260813_140000_add_product_variants.down,
    name: '20260813_140000_add_product_variants'
  },
  {
    up: migration_20260813_220000_add_marketing_banner.up,
    down: migration_20260813_220000_add_marketing_banner.down,
    name: '20260813_220000_add_marketing_banner'
  },
  {
    up: migration_20260814_224900_marketing_banners_array.up,
    down: migration_20260814_224900_marketing_banners_array.down,
    name: '20260814_224900_marketing_banners_array'
  },
  {
    up: migration_20260817_150000_add_product_categories.up,
    down: migration_20260817_150000_add_product_categories.down,
    name: '20260817_150000_add_product_categories'
  },
  {
    up: migration_20260818_120000_nav_item_appearance.up,
    down: migration_20260818_120000_nav_item_appearance.down,
    name: '20260818_120000_nav_item_appearance'
  },
  {
    up: migration_20260818_180000_product_badges.up,
    down: migration_20260818_180000_product_badges.down,
    name: '20260818_180000_product_badges'
  },
  {
    up: migration_20260818_190000_product_badge_priority.up,
    down: migration_20260818_190000_product_badge_priority.down,
    name: '20260818_190000_product_badge_priority'
  },
  {
    up: migration_20260819_100000_variant_pricing_mode.up,
    down: migration_20260819_100000_variant_pricing_mode.down,
    name: '20260819_100000_variant_pricing_mode'
  },
  {
    up: migration_20260819_140000_order_status_returned.up,
    down: migration_20260819_140000_order_status_returned.down,
    name: '20260819_140000_order_status_returned'
  },
  {
    up: migration_20260819_180000_coupons_shipping.up,
    down: migration_20260819_180000_coupons_shipping.down,
    name: '20260819_180000_coupons_shipping'
  },
  {
    up: migration_20260819_220000_order_status_notifications.up,
    down: migration_20260819_220000_order_status_notifications.down,
    name: '20260819_220000_order_status_notifications'
  },
  {
    up: migration_20260819_230000_locked_documents_rels.up,
    down: migration_20260819_230000_locked_documents_rels.down,
    name: '20260819_230000_locked_documents_rels'
  },
  {
    up: migration_20260820_090000_nav_opacity_mega_style.up,
    down: migration_20260820_090000_nav_opacity_mega_style.down,
    name: '20260820_090000_nav_opacity_mega_style'
  },
  {
    up: migration_20260820_140000_search_trigram.up,
    down: migration_20260820_140000_search_trigram.down,
    name: '20260820_140000_search_trigram'
  },
  {
    up: migration_20260820_170000_product_stock_state.up,
    down: migration_20260820_170000_product_stock_state.down,
    name: '20260820_170000_product_stock_state'
  },
  {
    up: migration_20260821_090000_stock_notifications.up,
    down: migration_20260821_090000_stock_notifications.down,
    name: '20260821_090000_stock_notifications'
  },
  {
    up: migration_20260821_150000_notification_attempts.up,
    down: migration_20260821_150000_notification_attempts.down,
    name: '20260821_150000_notification_attempts'
  },
  {
    up: migration_20260822_090000_notification_recipient.up,
    down: migration_20260822_090000_notification_recipient.down,
    name: '20260822_090000_notification_recipient'
  },
  {
    up: migration_20260822_190000_brand_logo.up,
    down: migration_20260822_190000_brand_logo.down,
    name: '20260822_190000_brand_logo'
  },
  {
    up: migration_20260823_090000_order_item_variant.up,
    down: migration_20260823_090000_order_item_variant.down,
    name: '20260823_090000_order_item_variant'
  },
  {
    up: migration_20260823_100000_variant_pricing_backfill.up,
    down: migration_20260823_100000_variant_pricing_backfill.down,
    name: '20260823_100000_variant_pricing_backfill'
  },
  {
    up: migration_20260823_120000_chrome_appearance.up,
    down: migration_20260823_120000_chrome_appearance.down,
    name: '20260823_120000_chrome_appearance'
  },
  {
    up: migration_20260826_100000_production_indexes.up,
    down: migration_20260826_100000_production_indexes.down,
    name: '20260826_100000_production_indexes'
  },
  {
    up: migration_20260826_110000_order_number_sequence.up,
    down: migration_20260826_110000_order_number_sequence.down,
    name: '20260826_110000_order_number_sequence'
  },
  {
    up: migration_20260826_120000_rate_limit_idempotency.up,
    down: migration_20260826_120000_rate_limit_idempotency.down,
    name: '20260826_120000_rate_limit_idempotency'
  },
  {
    up: migration_20260826_140000_mobile_category_strip.up,
    down: migration_20260826_140000_mobile_category_strip.down,
    name: '20260826_140000_mobile_category_strip'
  },
  {
    up: migration_20260826_150000_home_schema_drift.up,
    down: migration_20260826_150000_home_schema_drift.down,
    name: '20260826_150000_home_schema_drift'
  },
  {
    up: migration_20260829_090000_nav_strip_image_and_promo_modal.up,
    down: migration_20260829_090000_nav_strip_image_and_promo_modal.down,
    name: '20260829_090000_nav_strip_image_and_promo_modal'
  },
  {
    up: migration_20260829_120000_payment_settings_and_method_enum.up,
    down: migration_20260829_120000_payment_settings_and_method_enum.down,
    name: '20260829_120000_payment_settings_and_method_enum'
  },
  {
    up: migration_20260904_000000_theme_badge_and_newsletter_logo.up,
    down: migration_20260904_000000_theme_badge_and_newsletter_logo.down,
    name: '20260904_000000_theme_badge_and_newsletter_logo'
  },
  {
    up: migration_20260904_010000_newsletter_cta_radius_particles.up,
    down: migration_20260904_010000_newsletter_cta_radius_particles.down,
    name: '20260904_010000_newsletter_cta_radius_particles'
  },
  {
    up: migration_20260910_000000_idempotency_scope_and_payment_events.up,
    down: migration_20260910_000000_idempotency_scope_and_payment_events.down,
    name: '20260910_000000_idempotency_scope_and_payment_events'
  },
  // Out of date order on purpose. It is dated 20260823 but has never been
  // applied anywhere, and it adds constraints to tables that later migrations
  // create or alter — running it last is what guarantees every table it
  // touches exists. Payload tracks applied migrations by name, so its position
  // in this array only decides when it runs on a database that has not seen it.
  {
    up: migration_20260823_140000_integrity_constraints.up,
    down: migration_20260823_140000_integrity_constraints.down,
    name: '20260823_140000_integrity_constraints'
  },
  {
    up: migration_20260916_120000_routine_offer.up,
    down: migration_20260916_120000_routine_offer.down,
    name: '20260916_120000_routine_offer'
  },
  {
    up: migration_20260916_150000_featured_promo_fields.up,
    down: migration_20260916_150000_featured_promo_fields.down,
    name: '20260916_150000_featured_promo_fields'
  },
  {
    up: migration_20260916_190000_gift_offer.up,
    down: migration_20260916_190000_gift_offer.down,
    name: '20260916_190000_gift_offer'
  },
  {
    up: migration_20260917_010000_coffret_product.up,
    down: migration_20260917_010000_coffret_product.down,
    name: '20260917_010000_coffret_product'
  },
  {
    up: migration_20260917_020000_cta_banner_bg_image.up,
    down: migration_20260917_020000_cta_banner_bg_image.down,
    name: '20260917_020000_cta_banner_bg_image'
  },
  {
    up: migration_20260923_100000_cta_tile_url.up,
    down: migration_20260923_100000_cta_tile_url.down,
    name: '20260923_100000_cta_tile_url'
  },
  {
    up: migration_20261003_100000_category_image.up,
    down: migration_20261003_100000_category_image.down,
    name: '20261003_100000_category_image'
  },
  {
    up: migration_20261003_110000_category_banner.up,
    down: migration_20261003_110000_category_banner.down,
    name: '20261003_110000_category_banner'
  },
  {
    up: migration_20261003_120000_collection_cards_page.up,
    down: migration_20261003_120000_collection_cards_page.down,
    name: '20261003_120000_collection_cards_page'
  },
  {
    up: migration_20261013_100000_service_price_list.up,
    down: migration_20261013_100000_service_price_list.down,
    name: '20261013_100000_service_price_list'
  },
  {
    up: migration_20261013_110000_pages_posts_faqs.up,
    down: migration_20261013_110000_pages_posts_faqs.down,
    name: '20261013_110000_pages_posts_faqs'
  },
  {
    up: migration_20261016_100000_bookings.up,
    down: migration_20261016_100000_bookings.down,
    name: '20261016_100000_bookings'
  },
  {
    up: migration_20261016_120000_logo_footer_image.up,
    down: migration_20261016_120000_logo_footer_image.down,
    name: '20261016_120000_logo_footer_image'
  },
  {
    up: migration_20261223_160000_push_audience.up,
    down: migration_20261223_160000_push_audience.down,
    name: '20261223_160000_push_audience'
  },
  {
    up: migration_20261223_170000_push_failure_tracking.up,
    down: migration_20261223_170000_push_failure_tracking.down,
    name: '20261223_170000_push_failure_tracking'
  },
  {
    up: migration_20261224_100000_booking_customer_notifications.up,
    down: migration_20261224_100000_booking_customer_notifications.down,
    name: '20261224_100000_booking_customer_notifications'
  },
  {
    up: migration_20261224_130000_booking_reminder.up,
    down: migration_20261224_130000_booking_reminder.down,
    name: '20261224_130000_booking_reminder'
  },
];
