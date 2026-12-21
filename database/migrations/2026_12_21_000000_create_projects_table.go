package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createProjectsTable(ctx context.Context) error {
	return schema.Create(ctx, "projects", func(table *schema.Blueprint) {
		table.ID()
		table.String("title")
		table.Text("author")
		table.Text("genre")
		table.Integer("target_words").Nullable()
		table.Text("notes")
		table.Boolean("archived")
		table.JSON("progress")
		table.Integer("version")
		table.Timestamps()
	})
}
