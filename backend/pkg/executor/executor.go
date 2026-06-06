package executor

import (
	"bytes"
	"context"
	"fmt"
	"os/exec"
	"runtime"
	"time"
)

type ExecutionResult struct {
	Output string
	Error  string
	Success bool
}

type Executor struct {
	Timeout time.Duration
}

func NewExecutor(timeout time.Duration) *Executor {
	return &Executor{
		Timeout: timeout,
	}
}

func (e *Executor) Execute(command string) (*ExecutionResult, error) {
	ctx, cancel := context.WithTimeout(context.Background(), e.Timeout)
	defer cancel()

	var cmd *exec.Cmd
	if runtime.GOOS == "windows" {
		cmd = exec.CommandContext(ctx, "cmd", "/C", command)
	} else {
		cmd = exec.CommandContext(ctx, "bash", "-c", command)
	}

	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	err := cmd.Run()
	result := &ExecutionResult{
		Output: stdout.String(),
		Error:  stderr.String(),
	}

	if err != nil {
		if ctx.Err() == context.DeadlineExceeded {
			result.Error = fmt.Sprintf("command timed out after %s: %s", e.Timeout, err.Error())
			result.Success = false
			return result, nil
		}
		result.Success = false
		if result.Error == "" {
			result.Error = err.Error()
		}
		return result, nil
	}

	result.Success = true
	return result, nil
}
