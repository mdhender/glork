package feature_test

import (
	"testing"

	"app/tests"
)

func TestGlorkWorkspaceRenders(t *testing.T) {
	client := tests.New(t)

	client.Get("/").AssertOK().AssertInertia("Glork")
}
