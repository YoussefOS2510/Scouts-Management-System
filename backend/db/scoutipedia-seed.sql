-- Scoutipedia Categories (structural seed data - NOT demo content)
INSERT INTO scoutipedia_categories (id, name_ar, name_en, icon, description_ar, description_en, sort_order) VALUES
    ('fire', 'إشعال النار', 'Fire Starting', '🔥', 'طرق مختلفة لإشعال النار في البرية', 'Different methods for starting fires in the wilderness', 1),
    ('knots', 'العقد والأربطة', 'Knots and Lashings', '🪢', 'تعلم أنواع العقد المختلفة واستخداماتها', 'Learn different types of knots and their uses', 2),
    ('navigation', 'الملاحة والتوجيه', 'Navigation and Orientation', '🧭', 'قراءة الخرائط واستخدام البوصلة', 'Map reading and compass usage', 3),
    ('firstaid', 'الإسعافات الأولية', 'First Aid', '🏥', 'مهارات الإسعافات الأولية الأساسية', 'Essential first aid skills', 4),
    ('camping', 'المعسكرات', 'Camping', '⛺', 'نصب الخيام وتجهيز المعسكر', 'Tent pitching and campsite preparation', 5),
    ('signals', 'الإشارات والأعلام', 'Signals and Flags', '🏴', 'لغة الإشارات الكشفية وأنظمة الأعلام', 'Scout signaling and flag systems', 6),
    ('cooking', 'الطهي في الخلاء', 'Outdoor Cooking', '🍳', 'وصفات وطرق الطهي في البرية', 'Recipes and cooking methods in the wilderness', 7),
    ('sea', 'المهارات البحرية', 'Maritime Skills', '⚓', 'مهارات خاصة بالكشافة البحرية', 'Skills specific to sea scouts', 8)
ON CONFLICT (id) DO NOTHING;
