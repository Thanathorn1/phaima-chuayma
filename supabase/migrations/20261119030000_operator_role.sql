-- Command centre (กอ.ปภ. / EOC) staff. Own migration: a new enum value cannot be used in the same transaction.
alter type member_role add value if not exists 'operator';
