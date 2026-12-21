package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addCreationIDToProjects(ctx context.Context) error {
	return schema.Alter(ctx, "projects", func(table *schema.Blueprint) {
		table.String("creation_id").Nullable().Unique()
	})
}
