-- Indexes used by the property search endpoint. Run once after importing rets_property.sql.
-- The city and ZIP indexes (idx_L_City, idx_L_Zip) already come with the data dump.
-- sql_mode is relaxed for this session only: the table has a zero-date default
-- ('0000-00-00 00:00:00' on active_check) that MySQL's strict mode refuses to rebuild.
SET sql_mode = '';

CREATE INDEX idx_price ON rets_property(L_SystemPrice);
CREATE INDEX idx_beds_baths ON rets_property(L_Keyword2, LM_Dec_3);
CREATE INDEX idx_city_price ON rets_property(L_City, L_SystemPrice);
CREATE INDEX idx_city_beds_baths_price ON rets_property(L_City, L_Keyword2, LM_Dec_3, L_SystemPrice);
CREATE INDEX idx_listing_date ON rets_property(ListingContractDate);
CREATE INDEX idx_sqft ON rets_property(LM_Int2_3);