// macOS process facts and kernel exit status only; no UI or renderer operations.
#include <sys/event.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <libproc.h>
#include <errno.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

static volatile sig_atomic_t interrupted = 0;
static void stop(int signal_value) { (void)signal_value; interrupted = 1; }
static int identity(pid_t pid, const char *expected, struct proc_bsdinfo *info) {
    char path[PROC_PIDPATHINFO_MAXSIZE];
    memset(info, 0, sizeof(*info));
    return proc_pidpath(pid, path, sizeof(path)) > 0 && strcmp(path, expected) == 0
        && proc_pidinfo(pid, PROC_PIDTBSDINFO, 0, info, sizeof(*info)) == (int)sizeof(*info)
        && info->pbi_uid == getuid();
}
int main(int argc, char **argv) {
    if (argc != 4) return 64;
    char *end = NULL;
    long parsed = strtol(argv[1], &end, 10);
    if (!end || *end || parsed <= 1 || parsed > 2147483647L) return 64;
    pid_t pid = (pid_t)parsed;
    long timeout_seconds = strtol(argv[3], &end, 10);
    if (!end || *end || timeout_seconds < 1 || timeout_seconds > 900) return 64;
    struct proc_bsdinfo before, after;
    if (!identity(pid, argv[2], &before)) { perror("native-process-identity"); return 65; }
    int queue = kqueue();
    if (queue < 0) { perror("kqueue"); return 66; }
    struct kevent change, event;
    EV_SET(&change, pid, EVFILT_PROC, EV_ADD | EV_ENABLE | EV_ONESHOT, NOTE_EXIT | NOTE_EXITSTATUS, 0, NULL);
    if (kevent(queue, &change, 1, NULL, 0, NULL) < 0) { perror("register-process-exit"); close(queue); return 67; }
    if (!identity(pid, argv[2], &after) || before.pbi_start_tvsec != after.pbi_start_tvsec
        || before.pbi_start_tvusec != after.pbi_start_tvusec) { close(queue); return 68; }
    printf("{\"status\":\"native-process-watch-attached\",\"pid\":%d,\"uid\":%u,\"startSeconds\":%llu,\"startMicroseconds\":%llu,\"exactExecutablePathVerified\":true}\n",
        pid, before.pbi_uid, (unsigned long long)before.pbi_start_tvsec, (unsigned long long)before.pbi_start_tvusec);
    fflush(stdout);
    struct sigaction handler;
    memset(&handler, 0, sizeof(handler)); handler.sa_handler = stop;
    sigaction(SIGTERM, &handler, NULL); sigaction(SIGINT, &handler, NULL);
    struct timespec timeout = { timeout_seconds, 0 };
    int count = kevent(queue, NULL, 0, &event, 1, &timeout);
    int timed_out = count == 0 || interrupted;
    if (timed_out) {
        // The observed original birth identity must still match before cleanup.
        if (identity(pid, argv[2], &after) && before.pbi_start_tvsec == after.pbi_start_tvsec
            && before.pbi_start_tvusec == after.pbi_start_tvusec) kill(pid, SIGTERM);
        struct timespec grace = { 10, 0 };
        count = kevent(queue, NULL, 0, &event, 1, &grace);
        if (count == 0 && identity(pid, argv[2], &after)
            && before.pbi_start_tvsec == after.pbi_start_tvsec && before.pbi_start_tvusec == after.pbi_start_tvusec) {
            kill(pid, SIGKILL); count = kevent(queue, NULL, 0, &event, 1, &grace);
        }
    }
    if (count != 1 || event.filter != EVFILT_PROC || event.ident != (uintptr_t)pid
        || (event.flags & EV_ERROR) || !(event.fflags & NOTE_EXIT) || !(event.fflags & NOTE_EXITSTATUS)) { perror("native-process-exit"); close(queue); return 69; }
    int status = (int)event.data;
    printf("{\"status\":\"native-process-exit-observed\",\"pid\":%d,\"rawWaitStatus\":%d,\"code\":", pid, status);
    if (WIFEXITED(status)) printf("%d", WEXITSTATUS(status)); else printf("null");
    printf(",\"signalNumber\":"); if (WIFSIGNALED(status)) printf("%d", WTERMSIG(status)); else printf("null");
    printf(",\"timedOut\":%s,\"kernelExitStatusObserved\":true}\n", timed_out ? "true" : "false");
    fflush(stdout); close(queue); return 0;
}
